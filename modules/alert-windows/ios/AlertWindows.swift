import UIKit

/// React Native gives each alert a window of its own above the app, so nothing drawn in the app
/// can cover one. This hides those windows and brings them back, with the alerts still open.
/// Main thread only.
final class AlertWindows {
  private var hidden: [UIWindow] = []
  private weak var keyWindow: UIWindow?

  func hide() {
    let windows = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .flatMap { $0.windows }
    // The level tells them from the app's own window, which can have an action sheet open.
    let open = windows.filter {
      !$0.isHidden && $0.windowLevel > .alert
        && $0.rootViewController?.presentedViewController is UIAlertController
    }
    for window in open {
      if window.isKeyWindow {
        keyWindow = window
      }
      window.isHidden = true
      hidden.append(window)
    }
  }

  func show() {
    // An alert that was closed meanwhile has no scene any more.
    for window in hidden where window.windowScene != nil {
      window.isHidden = false
      if window === keyWindow {
        window.makeKey()
      }
    }
    hidden = []
    keyWindow = nil
  }
}
