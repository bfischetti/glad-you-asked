import ExpoModulesCore

/// What `src/backup/icloud/icloudBackupTarget.ts` uses. See docs/adr/0005.
public class ICloudBackupsModule: Module {
  /// Not the default queue, which other modules share: any of these can block for long.
  ///
  /// Writes and deletes run one by one, in the order they were asked for. JavaScript stops waiting
  /// after a while, so a write may finish late, and the delete that takes it back has to come after.
  private let changes = DispatchQueue(label: "gladyouasked.icloud-backups.changes", qos: .userInitiated)
  private let reads = DispatchQueue(label: "gladyouasked.icloud-backups.reads", qos: .userInitiated)

  public func definition() -> ModuleDefinition {
    Name("ICloudBackups")

    Function("isAvailable") {
      ICloudStore.isAvailable
    }

    AsyncFunction("write") { (name: String, file: Data) in
      try ICloudStore.write(name, file)
    }.runOnQueue(changes)

    AsyncFunction("list") { () async throws -> [[String: Any]] in
      try await ICloudStore.list().map { file in
        var fields: [String: Any] = ["name": file.name, "isUploaded": file.isUploaded]
        fields["uploadError"] = file.uploadError
        return fields
      }
    }

    AsyncFunction("read") { (name: String) -> Data in
      try ICloudStore.read(name)
    }.runOnQueue(reads)

    AsyncFunction("delete") { (name: String) in
      try ICloudStore.delete(name)
    }.runOnQueue(changes)
  }
}
