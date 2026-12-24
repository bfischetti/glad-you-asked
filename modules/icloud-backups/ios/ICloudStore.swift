import Foundation

struct StoredFile: Sendable {
  let name: String
  let isUploaded: Bool
  /// "full", "offline" or "failed".
  let uploadError: String?
}

enum ICloudError: Error {
  case unavailable, timedOut, notStarted
}

/// Files in the app's iCloud container, outside `Documents`, so the Files app doesn't show them.
enum ICloudStore {
  private static let readTimeout: TimeInterval = 60
  private static let listTimeout: TimeInterval = 20

  /// Signed in to iCloud, with iCloud Drive on.
  static var isAvailable: Bool { FileManager.default.ubiquityIdentityToken != nil }

  /// Not on the main thread: the first call can take a while.
  private static func folder() throws -> URL {
    guard let container = FileManager.default.url(forUbiquityContainerIdentifier: nil) else {
      throw ICloudError.unavailable
    }
    let folder = container.appendingPathComponent("Backups", isDirectory: true)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    return folder
  }

  /// Whole or not at all: written elsewhere first, then moved in. iCloud uploads it later.
  static func write(_ name: String, _ data: Data) throws {
    let target = try folder().appendingPathComponent(name)
    let temporary = FileManager.default.temporaryDirectory
      .appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: temporary) }
    try data.write(to: temporary)
    try coordinate(writing: target, .forReplacing) { url in
      // Moving in fails if there is one, as after the app was killed.
      try? FileManager.default.removeItem(at: url)
      try FileManager.default.setUbiquitous(true, itemAt: temporary, destinationURL: url)
    }
  }

  /// Downloads it first if it is only in iCloud, which without a connection would wait for ever.
  static func read(_ name: String) throws -> Data {
    let source = try folder().appendingPathComponent(name)
    let coordinator = NSFileCoordinator()
    let giveUp = DispatchWorkItem { coordinator.cancel() }
    DispatchQueue.global().asyncAfter(deadline: .now() + readTimeout, execute: giveUp)
    defer { giveUp.cancel() }
    var failure: NSError?
    var result: Result<Data, Error>?
    coordinator.coordinate(readingItemAt: source, error: &failure) { url in
      result = Result { try Data(contentsOf: url) }
    }
    return try value(of: result, or: failure)
  }

  /// Nothing to do if there is none.
  static func delete(_ name: String) throws {
    let target = try folder().appendingPathComponent(name)
    try coordinate(writing: target, .forDeleting) { url in
      do {
        try FileManager.default.removeItem(at: url)
      } catch CocoaError.fileNoSuchFile {
        // One that isn't on this phone can have a stand-in under another name.
        let standIn = url.deletingLastPathComponent().appendingPathComponent(".\(name).icloud")
        if FileManager.default.fileExists(atPath: standIn.path) {
          try FileManager.default.removeItem(at: standIn)
        }
      }
    }
  }

  static func list() async throws -> [StoredFile] {
    _ = try folder()
    return try await Listing().run(timeout: listTimeout)
  }

  private static func coordinate(
    writing url: URL, _ options: NSFileCoordinator.WritingOptions, _ body: (URL) throws -> Void
  ) throws {
    var failure: NSError?
    var result: Result<Void, Error>?
    NSFileCoordinator().coordinate(writingItemAt: url, options: options, error: &failure) { url in
      result = Result { try body(url) }
    }
    try value(of: result, or: failure)
  }

  private static func value<T>(of result: Result<T, Error>?, or failure: NSError?) throws -> T {
    if let failure { throw failure }
    guard let result else { throw ICloudError.timedOut }
    return try result.get()
  }
}

/// Files another phone made are only known through a metadata query. It lives on the main thread.
@MainActor
private final class Listing {
  private let query = NSMetadataQuery()
  private var observer: NSObjectProtocol?
  private var continuation: CheckedContinuation<[StoredFile], Error>?

  func run(timeout: TimeInterval) async throws -> [StoredFile] {
    query.searchScopes = [NSMetadataQueryUbiquitousDataScope]
    query.predicate = NSPredicate(format: "%K LIKE '*.gyasnap'", NSMetadataItemFSNameKey)
    return try await withCheckedThrowingContinuation { continuation in
      self.continuation = continuation
      observer = NotificationCenter.default.addObserver(
        forName: .NSMetadataQueryDidFinishGathering, object: query, queue: .main
      ) { _ in
        MainActor.assumeIsolated { self.finish(.success(self.files())) }
      }
      DispatchQueue.main.asyncAfter(deadline: .now() + timeout) {
        MainActor.assumeIsolated { self.finish(.failure(ICloudError.timedOut)) }
      }
      if !query.start() { finish(.failure(ICloudError.notStarted)) }
    }
  }

  private func files() -> [StoredFile] {
    query.disableUpdates()
    return query.results.compactMap { result in
      guard let item = result as? NSMetadataItem,
        let name = item.value(forAttribute: NSMetadataItemFSNameKey) as? String
      else { return nil }
      let uploaded = item.value(forAttribute: NSMetadataUbiquitousItemIsUploadedKey) as? Bool
      let error = item.value(forAttribute: NSMetadataUbiquitousItemUploadingErrorKey) as? NSError
      return StoredFile(
        name: name, isUploaded: uploaded ?? false, uploadError: error.map(Self.reason))
    }
  }

  private static func reason(_ error: NSError) -> String {
    switch error.code {
    case NSUbiquitousFileNotUploadedDueToQuotaError: return "full"
    case NSUbiquitousFileUbiquityServerNotAvailable: return "offline"
    default: return "failed"
    }
  }

  /// Only the first time: the time limit also comes after it has finished.
  private func finish(_ result: Result<[StoredFile], Error>) {
    guard let continuation else { return }
    self.continuation = nil
    query.stop()
    if let observer { NotificationCenter.default.removeObserver(observer) }
    continuation.resume(with: result)
  }
}
