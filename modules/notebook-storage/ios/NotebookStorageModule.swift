import ExpoModulesCore

public class NotebookStorageModule: Module {
  public func definition() -> ModuleDefinition {
    Name("NotebookStorage")

    // Synchronous because the database can't be opened until this is done.
    Function("prepareDirectory") { (databaseName: String) -> String in
      var directory = try FileManager.default
        .url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
        .appendingPathComponent("Notebook", isDirectory: true)
      try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)

      // Set on the folder, so it also covers the -wal and -shm files SQLite creates and
      // deletes. Set before anything is moved in, and again on every launch.
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try directory.setResourceValues(values)

      try self.moveLegacyDatabase(named: databaseName, to: directory)
      return directory.path
    }
  }

  /// Early dev builds kept the database in Documents/SQLite, the expo-sqlite default.
  private func moveLegacyDatabase(named name: String, to directory: URL) throws {
    let files = FileManager.default
    let legacy = try files
      .url(for: .documentDirectory, in: .userDomainMask, appropriateFor: nil, create: false)
      .appendingPathComponent("SQLite", isDirectory: true)
      .appendingPathComponent(name)
    let target = directory.appendingPathComponent(name)
    guard files.fileExists(atPath: legacy.path), !files.fileExists(atPath: target.path) else {
      return
    }

    // The -wal file holds the latest writes. It moves before the database, so if this is
    // interrupted the next launch finds the database still in Documents and finishes.
    let legacyWal = legacy.path + "-wal"
    let targetWal = target.path + "-wal"
    if files.fileExists(atPath: legacyWal) {
      if files.fileExists(atPath: targetWal) {
        try files.removeItem(atPath: targetWal)
      }
      try files.moveItem(atPath: legacyWal, toPath: targetWal)
    }
    // SQLite rebuilds -shm from -wal.
    try? files.removeItem(atPath: legacy.path + "-shm")
    try files.moveItem(at: legacy, to: target)
  }
}
