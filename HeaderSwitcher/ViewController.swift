//
//  ViewController.swift
//  HeaderSwitcher
//

import Cocoa
import SafariServices
import WebKit

let extensionBundleIdentifier = "io.github.yongfeifelixwu.headerswitcher.Extension"

class ViewController: NSViewController, WKNavigationDelegate, WKScriptMessageHandler {

    @IBOutlet var webView: WKWebView!

    override func viewDidLoad() {
        super.viewDidLoad()

        self.webView.navigationDelegate = self
        self.webView.configuration.userContentController.add(self, name: "controller")

        guard let page = Bundle.main.url(forResource: "Main", withExtension: "html") else {
            return
        }
        self.webView.loadFileURL(page, allowingReadAccessTo: Bundle.main.resourceURL!)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        fitWindowToContent()

        SFSafariExtensionManager.getStateOfSafariExtension(withIdentifier: extensionBundleIdentifier) { state, error in
            guard let state = state, error == nil else { return }
            DispatchQueue.main.async {
                webView.evaluateJavaScript("show(\(state.isEnabled), true)") { _, _ in
                    self.fitWindowToContent()
                }
            }
        }
    }

    /// 让窗口高度跟随内容实际高度，避免出现滚动条
    private func fitWindowToContent() {
        guard let window = view.window else { return }

        let js = "(function(){var p=document.querySelector('.panel');" +
                 "if(!p){return 0;}return Math.ceil(p.getBoundingClientRect().height);})()"

        webView.evaluateJavaScript(js) { value, _ in
            guard let panelHeight = (value as? NSNumber)?.doubleValue, panelHeight > 100 else { return }

            let width = window.contentView?.bounds.width ?? 425
            let currentHeight = window.contentView?.bounds.height ?? 0
            let target = NSSize(width: width, height: panelHeight + 28)

            guard abs(currentHeight - target.height) > 1 else { return }
            window.setContentSize(target)
            window.center()
        }
    }

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard let body = message.body as? String, body == "open-preferences" else { return }

        SFSafariApplication.showPreferencesForExtension(withIdentifier: extensionBundleIdentifier) { _ in
            DispatchQueue.main.async {
                NSApplication.shared.terminate(nil)
            }
        }
    }
}
