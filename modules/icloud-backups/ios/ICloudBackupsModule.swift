import ExpoModulesCore

/// What `src/backup/icloud/icloudBackupTarget.ts` uses. See docs/adr/0005.
public class ICloudBackupsModule: Module {
  /// Its own, because a download can block it, and other modules share the default one.
  private let queue = DispatchQueue(label: "gladyouasked.icloud-backups", qos: .userInitiated)

  public func definition() -> ModuleDefinition {
    Name("ICloudBackups")

    Function("isAvailable") {
      ICloudStore.isAvailable
    }

    AsyncFunction("write") { (name: String, file: Data) in
      try ICloudStore.write(name, file)
    }.runOnQueue(queue)

    AsyncFunction("list") { () async throws -> [[String: Any]] in
      try await ICloudStore.list().map { file in
        var fields: [String: Any] = ["name": file.name, "isUploaded": file.isUploaded]
        fields["uploadError"] = file.uploadError
        return fields
      }
    }

    AsyncFunction("read") { (name: String) -> Data in
      try ICloudStore.read(name)
    }.runOnQueue(queue)

    AsyncFunction("delete") { (name: String) in
      try ICloudStore.delete(name)
    }.runOnQueue(queue)
  }
}
