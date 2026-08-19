package com.alraziq.pos

import android.annotation.SuppressLint
import com.sunmi.peripheral.printer.InnerResultCallback
import android.os.Build
import android.os.Bundle
import android.content.Intent
import android.net.Uri
import android.util.Log
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.ValueCallback
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import com.sunmi.peripheral.printer.InnerPrinterCallback
import com.sunmi.peripheral.printer.InnerPrinterManager
import com.sunmi.peripheral.printer.SunmiPrinterService
import com.sunmi.peripheral.printer.InnerPrinterException
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var printer: SunmiReceiptPrinter
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val uris = if (result.resultCode == RESULT_OK) {
                WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
            } else null
            fileChooserCallback?.onReceiveValue(uris)
            fileChooserCallback = null
        }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        printer = SunmiReceiptPrinter(this, ::sendPrintResult)
        printer.connect()

        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = true
            settings.allowContentAccess = false
            settings.setSupportZoom(false)
            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(
                    webView: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>,
                    fileChooserParams: FileChooserParams
                ): Boolean {
                    fileChooserCallback?.onReceiveValue(null)
                    fileChooserCallback = filePathCallback
                    return try {
                        val intent = fileChooserParams.createIntent().apply {
                            type = "image/*"
                            addCategory(Intent.CATEGORY_OPENABLE)
                        }
                        fileChooserLauncher.launch(intent)
                        true
                    } catch (error: Exception) {
                        fileChooserCallback = null
                        filePathCallback.onReceiveValue(null)
                        false
                    }
                }
            }
            webViewClient = WebViewClient()
            addJavascriptInterface(PrinterBridge(printer), "SunmiPrinter")
            loadUrl("file:///android_asset/www/index.html")
        }
        setContentView(webView)
        // Defer until the decor view is attached to the window â€” calling
        // getInsetsController() before attachment throws on some OEM ROMs
        // (observed on Oplus/ColorOS) instead of returning null.
        window.decorView.post { hideSystemBars() }
    }

    override fun onDestroy() {
        printer.disconnect()
        webView.destroy()
        super.onDestroy()
    }

    override fun onBackPressed() {
        if (!::webView.isInitialized) return
        webView.evaluateJavascript(
            "(window.handleAndroidBack ? window.handleAndroidBack() : 'unhandled')"
        ) { result ->
            // Admin pages without the POS back handler can still use WebView
            // history. The POS itself never closes from the device Back button.
            if (result == "\"unhandled\"" && webView.canGoBack()) webView.goBack()
        }
    }

    private fun hideSystemBars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val controller = window.decorView.windowInsetsController ?: return
            controller.hide(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
            controller.systemBarsBehavior =
                WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = (
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_FULLSCREEN
            )
        }
    }

    private fun sendPrintResult(success: Boolean, message: String) {
        val json = JSONObject().put("success", success).put("message", message).toString()
        runOnUiThread {
            if (::webView.isInitialized) {
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('sunmi-print-result',{detail:$json}));",
                    null
                )
            }
        }
    }
}

/** Exposed only to the locally bundled WebView pages. */
private class PrinterBridge(private val printer: SunmiReceiptPrinter) {
    @JavascriptInterface
    fun print(receiptJson: String) = printer.print(receiptJson)

    @JavascriptInterface
    fun printPlainText(text: String) = printer.printPlainText(text)

    /** The SUNMI firmware on this device does not return print callbacks.
     * The operator confirms a completed print with the POS Done button. */
    @JavascriptInterface
    fun done(): String = printer.completeManually()

    @JavascriptInterface
    fun getStatus(): String = printer.status()
}

private class SunmiReceiptPrinter(
    private val activity: MainActivity,
    private val reportResult: (Boolean, String) -> Unit
) {
    companion object { private const val TAG = "AlRaziqPrinter" }
    private val worker = Executors.newSingleThreadExecutor()
    @Volatile private var service: SunmiPrinterService? = null
    @Volatile private var connected = false
    @Volatile private var printing = false

    private val connection = object : InnerPrinterCallback() {
        override fun onConnected(printerService: SunmiPrinterService) {
            service = printerService
            connected = true
            Log.i(TAG, "SUNMI printer service connected")
        }

        override fun onDisconnected() {
            Log.w(TAG, "SUNMI printer service disconnected")
            service = null
            connected = false
        }
    }

    fun connect() {
        InnerPrinterManager.getInstance().bindService(activity, connection)
    }

    fun disconnect() {
        worker.shutdownNow()
        InnerPrinterManager.getInstance().unBindService(activity, connection)
        connected = false
        service = null
    }

    fun status(): String = when {
        printing -> "printing"
        connected && service != null -> "ready"
        else -> "unavailable"
    }

    /** Releases a job after the operator has confirmed the paper printed.
     * This is required on devices that never invoke InnerResultCallback. */
    fun completeManually(): String {
        Log.i(TAG, "Manual completion requested; clearing busy state (was printing=$printing).")
        printing = false
        return status()
    }

    fun print(receiptJson: String) {
        if (printing) {
            Log.w(TAG, "Receipt print rejected: app print lock is still active")
            reportResult(false, "Printer is busy. Please wait.")
            return
        }
        printing = true
        Log.i(TAG, "Receipt print accepted; waiting for operator to press Done")
        worker.execute {
            try {
                val printerService = service ?: throw IllegalStateException(
                    "SUNMI printer service is not connected. Check that the printer service is enabled."
                )
                val receipt = JSONObject(receiptJson)
                printerService.enterPrinterBuffer(true)
                printerService.printerInit(null)
                printerService.setFontSize(30f, null)
                printerService.sendRAWData(byteArrayOf(0x1B, 0x45, 0x01), null)
                printerService.setAlignment(1, null)
                printerService.printText(receiptText(receipt), null)
                // V2 receipts are torn manually; feeding avoids a receipt getting stuck at the outlet.
                printerService.lineWrap(4, null)
                printerService.sendRAWData(byteArrayOf(0x1B, 0x45, 0x00), null)
                // This SUNMI firmware does not reliably invoke completion callbacks.
                // The POS Done button is the explicit operator confirmation instead.
                printerService.exitPrinterBufferWithCallback(true, null)
                Log.i(TAG, "Receipt data sent to SUNMI; print lock remains active until Done")
            } catch (error: Exception) {
                Log.e(TAG, "Receipt print could not be sent", error)
                printing = false
                reportResult(false, error.message ?: "Unable to send receipt to the printer.")
            }
        }
    }

    fun printPlainText(text: String) {
        if (printing) {
            Log.w(TAG, "Plain-text print rejected: app print lock is still active")
            reportResult(false, "Printer is busy. Please wait.")
            return
        }
        printing = true
        Log.i(TAG, "Plain-text print accepted; waiting for operator to press Done")
        worker.execute {
            try {
                val printerService = service ?: throw IllegalStateException("SUNMI printer service is not connected.")
                printerService.enterPrinterBuffer(true)
                printerService.printerInit(null)
                printerService.setFontSize(30f, null)
                printerService.sendRAWData(byteArrayOf(0x1B, 0x45, 0x01), null)
                printerService.setAlignment(0, null)
                printerService.printText(text, null)
                printerService.lineWrap(4, null)
                printerService.sendRAWData(byteArrayOf(0x1B, 0x45, 0x00), null)
                printerService.exitPrinterBufferWithCallback(true, null)
                Log.i(TAG, "Plain-text data sent to SUNMI; print lock remains active until Done")
            } catch (error: Exception) {
                Log.e(TAG, "Plain-text print could not be sent", error)
                printing = false
                reportResult(false, error.message ?: "Unable to send text to the printer.")
            }
        }
    }

private fun completionCallback() = object : InnerResultCallback() {
        override fun onRunResult(isSuccess: Boolean) = Unit
        override fun onReturnString(value: String?) = Unit
        override fun onRaiseException(code: Int, msg: String?) {
            printing = false
            reportResult(false, msg ?: "Printer error ($code).")
        }
        override fun onPrintResult(code: Int, msg: String?) {
            printing = false
            // Fires only after the transaction has genuinely finished printing
            // (paper physically out), per SUNMI's transaction-print API.
            if (code == 0) reportResult(true, "Bill printed successfully.")
            else reportResult(false, msg ?: "Printer error ($code). Check paper and retry.")
        }
    }

    private fun receiptText(receipt: JSONObject): String = buildString {
        fun line(value: String = "") = append(value).append('\n')
        fun divider() = line("------------------------")
        fun money(value: Double) = "Rs. ${"%.0f".format(value)}"
        fun twoColumns(left: String, right: String): String {
            val width = 21
            val gap = (width - left.length - right.length).coerceAtLeast(1)
            return left.take(width - right.length - 1) + " ".repeat(gap) + right
        }

        line(receipt.optString("restaurantName", "AL RAZIQ FAST FOOD"))
        receipt.optString("address").takeIf { it.isNotBlank() }?.let(::line)
        receipt.optString("phone").takeIf { it.isNotBlank() }?.let(::line)
        divider()
        line("Bill: ${receipt.optString("orderNumber")}")
        val printedDate = receipt.optString("date")
            .replace(Regex("(\\d{1,2}:\\d{2}):\\d{2}"), "$1")
        line("Date: $printedDate")
        line("Type: ${receipt.optString("orderType")}")
        line("Payment: ${receipt.optString("payment")}")
        receipt.optString("customerContact").takeIf { it.isNotBlank() }?.let { line("Customer: $it") }
        divider()
        val items: JSONArray = receipt.optJSONArray("items") ?: JSONArray()
        for (index in 0 until items.length()) {
            val item = items.getJSONObject(index)
            line(item.optString("name"))
            item.optString("details").takeIf { it.isNotBlank() }?.split(",")?.forEach { line(it.trim()) }
            line(twoColumns(
                "${item.optInt("qty")} x ${money(item.optDouble("price"))}",
                money(item.optDouble("total"))
            ))
        }
        divider()
        line(twoColumns("Subtotal", money(receipt.optDouble("subtotal"))))
        line(twoColumns("Tax (${receipt.optDouble("taxRate")}%)", money(receipt.optDouble("tax"))))
        line(twoColumns("Discount", "-${money(receipt.optDouble("discount"))}"))
        receipt.optDouble("delivery").takeIf { it > 0 }?.let {
            line(twoColumns("Delivery", money(it)))
        }
        divider()
        line(twoColumns("TOTAL", money(receipt.optDouble("total"))))
        divider()
        line("Thank you - visit again!")
        line("Developed By:             Loopdevelopers.com")
    }
}
