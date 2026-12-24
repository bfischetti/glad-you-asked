import ExpoModulesCore

public class AlertWindowsModule: Module {
  private let alerts = AlertWindows()

  public func definition() -> ModuleDefinition {
    Name("AlertWindows")

    AsyncFunction("hide") {
      self.alerts.hide()
    }.runOnQueue(.main)

    AsyncFunction("show") {
      self.alerts.show()
    }.runOnQueue(.main)
  }
}
