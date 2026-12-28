package com.advacon.smartoperations

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.media.MediaScannerConnection
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.SystemClock
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.MediaStore
import android.provider.Settings
import android.util.Base64
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowManager
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.MimeTypeMap
import android.webkit.PermissionRequest
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.core.widget.NestedScrollView
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import androidx.webkit.WebSettingsCompat
import androidx.webkit.WebViewFeature
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors
import kotlin.math.abs

class MainActivity : AppCompatActivity() {

    private lateinit var rootContainer: FrameLayout
    private lateinit var dashboardContainer: FrameLayout
    private lateinit var swipeRefresh: SwipeRefreshLayout
    private lateinit var webView: WebView
    private lateinit var topProgressBar: ProgressBar
    private lateinit var fabQuickShare: ImageButton
    private lateinit var offlineContainer: NestedScrollView
    private lateinit var permissionGateContainer: NestedScrollView

    private lateinit var statusLocation: TextView
    private lateinit var statusStorage: TextView
    private lateinit var statusCamera: TextView
    private lateinit var statusNotif: TextView

    private var webViewInitialized = false
    private var initialLoadTriggered = false
    private var pendingTargetUrl: String? = null
    private var autoPromptedOnce = false
    private var lastPermRequestTime = 0L

    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null
    private var pendingCameraPhotoUri: Uri? = null

    private val ioExecutor = Executors.newCachedThreadPool()

    private val permissionsLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) {
        val elapsed = SystemClock.elapsedRealtime() - lastPermRequestTime
        refreshPermissionGateUI()
        if (areAllMandatoryPermissionsGranted()) {
            unlockAndLoadDashboard()
        } else if (elapsed < 320L) {
            // System dialog was suppressed ("Don't ask again" / permanently denied) -> guide to Settings
            Toast.makeText(this, getString(R.string.perm_toast_settings), Toast.LENGTH_LONG).show()
            openAppSettings()
        }
    }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = fileUploadCallback
        fileUploadCallback = null
        val cameraUri = pendingCameraPhotoUri
        pendingCameraPhotoUri = null

        if (callback == null) return@registerForActivityResult

        if (result.resultCode != Activity.RESULT_OK) {
            callback.onReceiveValue(null)
            return@registerForActivityResult
        }

        val data = result.data
        val uris = mutableListOf<Uri>()

        if (data != null) {
            val clipData = data.clipData
            if (clipData != null && clipData.itemCount > 0) {
                for (i in 0 until clipData.itemCount) {
                    clipData.getItemAt(i)?.uri?.let { uris.add(it) }
                }
            } else {
                data.data?.let { uris.add(it) }
            }
        }

        // If no gallery/document data was returned, check if the Camera wrote to cameraUri
        if (uris.isEmpty() && cameraUri != null) {
            try {
                contentResolver.openInputStream(cameraUri)?.use { stream ->
                    if (stream.available() > 0) {
                        uris.add(cameraUri)
                    }
                }
            } catch (_: Exception) {
                // Ignore empty temp camera file
            }
        }

        if (uris.isNotEmpty()) {
            callback.onReceiveValue(uris.toTypedArray())
        } else {
            callback.onReceiveValue(null)
        }
    }

    /**
     * Lock fontScale to 1.0f across all OEM Android skins (Samsung One UI, Xiaomi HyperOS/MIUI,
     * Huawei, Oppo, Vivo, Pixel) so both native views and WebView look 100% identical on every phone.
     */
    override fun attachBaseContext(newBase: Context) {
        val config = Configuration(newBase.resources.configuration)
        if (config.fontScale != 1.0f) {
            config.fontScale = 1.0f
        }
        super.attachBaseContext(newBase.createConfigurationContext(config))
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Edge-to-edge & notched / punch-hole / bezel-less cutout support
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = Color.WHITE
        window.navigationBarColor = Color.WHITE

        setContentView(R.layout.activity_main)

        val insetsController = WindowInsetsControllerCompat(window, window.decorView)
        insetsController.isAppearanceLightStatusBars = true
        insetsController.isAppearanceLightNavigationBars = true

        rootContainer = findViewById(R.id.rootContainer)
        dashboardContainer = findViewById(R.id.dashboardContainer)
        swipeRefresh = findViewById(R.id.swipeRefresh)
        webView = findViewById(R.id.webView)
        topProgressBar = findViewById(R.id.topProgressBar)
        fabQuickShare = findViewById(R.id.fabQuickShare)
        offlineContainer = findViewById(R.id.offlineContainer)
        permissionGateContainer = findViewById(R.id.permissionGateContainer)

        statusLocation = findViewById(R.id.statusLocation)
        statusStorage = findViewById(R.id.statusStorage)
        statusCamera = findViewById(R.id.statusCamera)
        statusNotif = findViewById(R.id.statusNotif)

        // Apply system bars + display cutout + keyboard IME insets cleanly on all screen types
        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, windowInsets ->
            val insets = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() or
                    WindowInsetsCompat.Type.displayCutout() or
                    WindowInsetsCompat.Type.ime()
            )
            view.setPadding(insets.left, insets.top, insets.right, insets.bottom)
            WindowInsetsCompat.CONSUMED
        }

        // Clear session-only cookies on fresh cold start so closing the app logs out cleanly
        if (savedInstanceState == null) {
            CookieManager.getInstance().removeSessionCookies(null)
            CookieManager.getInstance().flush()
        }

        pendingTargetUrl = intent?.getStringExtra(NotificationScheduler.EXTRA_TARGET_URL)

        findViewById<Button>(R.id.btnGrantPermissions).setOnClickListener {
            requestAllMandatoryPermissions()
        }
        findViewById<Button>(R.id.btnOpenSettings).setOnClickListener {
            openAppSettings()
        }
        findViewById<Button>(R.id.btnRetryConnection).setOnClickListener {
            if (isNetworkConnected()) {
                offlineContainer.visibility = View.GONE
                val current = webView.url
                if (current.isNullOrBlank() || current == "about:blank") {
                    webView.loadUrl(pendingTargetUrl ?: NotificationScheduler.URL_HOME)
                } else {
                    webView.reload()
                }
            } else {
                Toast.makeText(this, getString(R.string.offline_title), Toast.LENGTH_SHORT).show()
            }
        }

        setupDraggableQuickShareButton()
        setupBackNavigation()

        refreshPermissionGateUI()
        if (areAllMandatoryPermissionsGranted()) {
            unlockAndLoadDashboard()
        } else {
            lockDashboardBehindPermissionGate()
            if (!autoPromptedOnce) {
                autoPromptedOnce = true
                rootContainer.postDelayed({
                    if (!isFinishing && !areAllMandatoryPermissionsGranted()) {
                        requestAllMandatoryPermissions()
                    }
                }, 250L)
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val target = intent.getStringExtra(NotificationScheduler.EXTRA_TARGET_URL)
        if (!target.isNullOrBlank()) {
            pendingTargetUrl = target
            if (areAllMandatoryPermissionsGranted() && webViewInitialized) {
                offlineContainer.visibility = View.GONE
                webView.loadUrl(target)
                pendingTargetUrl = null
            }
        }
    }

    override fun onResume() {
        super.onResume()
        refreshPermissionGateUI()
        if (areAllMandatoryPermissionsGranted()) {
            unlockAndLoadDashboard()
        } else {
            lockDashboardBehindPermissionGate()
        }
    }

    override fun onDestroy() {
        fileUploadCallback?.onReceiveValue(null)
        fileUploadCallback = null
        if (isFinishing) {
            CookieManager.getInstance().removeSessionCookies(null)
            CookieManager.getInstance().flush()
        }
        if (webViewInitialized) {
            webView.stopLoading()
            webView.destroy()
        }
        ioExecutor.shutdownNow()
        super.onDestroy()
    }

    // =========================================================================
    // 1. MANDATORY 4-PERMISSION GATE (Location + Storage + Camera + Notifications)
    // =========================================================================

    private fun hasPerm(permission: String): Boolean {
        return ContextCompat.checkSelfPermission(this, permission) ==
            PackageManager.PERMISSION_GRANTED
    }

    private fun isLocationGranted(): Boolean {
        return hasPerm(Manifest.permission.ACCESS_FINE_LOCATION) ||
            hasPerm(Manifest.permission.ACCESS_COARSE_LOCATION)
    }

    private fun isCameraGranted(): Boolean {
        return hasPerm(Manifest.permission.CAMERA)
    }

    private fun isStorageGranted(): Boolean {
        return when {
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE -> {
                // Android 14+ (API 34+)
                hasPerm(Manifest.permission.READ_MEDIA_IMAGES) ||
                    hasPerm(Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED)
            }
            Build.VERSION.SDK_INT == Build.VERSION_CODES.TIRAMISU -> {
                // Android 13 (API 33)
                hasPerm(Manifest.permission.READ_MEDIA_IMAGES)
            }
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q -> {
                // Android 10 - 12L (API 29..32)
                hasPerm(Manifest.permission.READ_EXTERNAL_STORAGE)
            }
            else -> {
                // Android 7.0 - 9.0 (API 24..28)
                hasPerm(Manifest.permission.READ_EXTERNAL_STORAGE) &&
                    hasPerm(Manifest.permission.WRITE_EXTERNAL_STORAGE)
            }
        }
    }

    private fun isNotificationsGranted(): Boolean {
        val enabledInSystem = NotificationManagerCompat.from(this).areNotificationsEnabled()
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            hasPerm(Manifest.permission.POST_NOTIFICATIONS) && enabledInSystem
        } else {
            enabledInSystem
        }
    }

    private fun areAllMandatoryPermissionsGranted(): Boolean {
        return isLocationGranted() &&
            isStorageGranted() &&
            isCameraGranted() &&
            isNotificationsGranted()
    }

    private fun buildMissingPermissionsArray(): Array<String> {
        val missing = mutableListOf<String>()

        if (!isLocationGranted()) {
            missing.add(Manifest.permission.ACCESS_FINE_LOCATION)
            missing.add(Manifest.permission.ACCESS_COARSE_LOCATION)
        }

        if (!isStorageGranted()) {
            when {
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE -> {
                    missing.add(Manifest.permission.READ_MEDIA_IMAGES)
                    missing.add(Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED)
                }
                Build.VERSION.SDK_INT == Build.VERSION_CODES.TIRAMISU -> {
                    missing.add(Manifest.permission.READ_MEDIA_IMAGES)
                }
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q -> {
                    missing.add(Manifest.permission.READ_EXTERNAL_STORAGE)
                }
                else -> {
                    missing.add(Manifest.permission.READ_EXTERNAL_STORAGE)
                    missing.add(Manifest.permission.WRITE_EXTERNAL_STORAGE)
                }
            }
        }

        if (!isCameraGranted()) {
            missing.add(Manifest.permission.CAMERA)
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            !hasPerm(Manifest.permission.POST_NOTIFICATIONS)
        ) {
            missing.add(Manifest.permission.POST_NOTIFICATIONS)
        }

        return missing.distinct().toTypedArray()
    }

    private fun requestAllMandatoryPermissions() {
        val missing = buildMissingPermissionsArray()
        if (missing.isNotEmpty()) {
            lastPermRequestTime = SystemClock.elapsedRealtime()
            permissionsLauncher.launch(missing)
        } else if (!isNotificationsGranted()) {
            // Runtime permissions granted, but notifications disabled at OS level
            Toast.makeText(this, getString(R.string.perm_toast_settings), Toast.LENGTH_LONG).show()
            openNotificationSettings()
        }
    }

    private fun refreshPermissionGateUI() {
        updateStatusBadge(statusLocation, isLocationGranted())
        updateStatusBadge(statusStorage, isStorageGranted())
        updateStatusBadge(statusCamera, isCameraGranted())
        updateStatusBadge(statusNotif, isNotificationsGranted())
    }

    private fun updateStatusBadge(badge: TextView, granted: Boolean) {
        if (granted) {
            badge.text = getString(R.string.perm_status_granted)
            badge.setBackgroundResource(R.drawable.bg_pill_granted)
            badge.setTextColor(ContextCompat.getColor(this, R.color.advacon_emerald))
        } else {
            badge.text = getString(R.string.perm_status_required)
            badge.setBackgroundResource(R.drawable.bg_pill_required)
            badge.setTextColor(ContextCompat.getColor(this, R.color.advacon_amber))
        }
    }

    private fun lockDashboardBehindPermissionGate() {
        dashboardContainer.visibility = View.GONE
        offlineContainer.visibility = View.GONE
        permissionGateContainer.visibility = View.VISIBLE
        if (webViewInitialized) {
            webView.onPause()
        }
    }

    private fun unlockAndLoadDashboard() {
        // Schedule offline 8:30 AM Timesheet & 4:00 PM Daily KPIs alarms immediately
        NotificationScheduler.scheduleAllDailyReminders(this)

        permissionGateContainer.visibility = View.GONE
        dashboardContainer.visibility = View.VISIBLE

        if (!webViewInitialized) {
            configureWebView()
            webViewInitialized = true
        } else {
            webView.onResume()
        }

        val target = pendingTargetUrl
        if (!initialLoadTriggered) {
            initialLoadTriggered = true
            pendingTargetUrl = null
            val startUrl = target ?: NotificationScheduler.URL_HOME
            if (isNetworkConnected()) {
                offlineContainer.visibility = View.GONE
                webView.loadUrl(startUrl)
            } else {
                offlineContainer.visibility = View.VISIBLE
            }
        } else if (!target.isNullOrBlank()) {
            pendingTargetUrl = null
            offlineContainer.visibility = View.GONE
            webView.loadUrl(target)
        }
    }

    private fun openAppSettings() {
        try {
            val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.fromParts("package", packageName, null)
            }
            startActivity(intent)
        } catch (_: Exception) {
            startActivity(Intent(Settings.ACTION_SETTINGS))
        }
    }

    private fun openNotificationSettings() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                    putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
                }
                startActivity(intent)
            } else {
                openAppSettings()
            }
        } catch (_: Exception) {
            openAppSettings()
        }
    }

    // =========================================================================
    // 2. WEBVIEW CONFIGURATION, UPLOADS, DOWNLOADS & SOCIAL SHARING
    // =========================================================================

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        val settings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.allowFileAccess = true
        settings.allowContentAccess = true
        settings.loadWithOverviewMode = true
        settings.useWideViewPort = true
        settings.builtInZoomControls = false
        settings.displayZoomControls = false
        settings.setSupportZoom(false)
        settings.textZoom = 100 // Identical typography across all OEM devices
        settings.defaultTextEncodingName = "utf-8"
        settings.mediaPlaybackRequiresUserGesture = false
        settings.cacheMode = WebSettings.LOAD_DEFAULT
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        settings.setGeolocationEnabled(true)
        settings.setSupportMultipleWindows(false)

        // Prevent Xiaomi MIUI / Samsung One UI / Oppo forced dark mode from altering dashboard UI
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            webView.isForceDarkAllowed = false
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
            WebSettingsCompat.setAlgorithmicDarkeningAllowed(settings, false)
        }
        @Suppress("DEPRECATION")
        if (WebViewFeature.isFeatureSupported(WebViewFeature.FORCE_DARK)) {
            WebSettingsCompat.setForceDark(settings, WebSettingsCompat.FORCE_DARK_OFF)
        }

        val cookieManager = CookieManager.getInstance()
        cookieManager.setAcceptCookie(true)
        cookieManager.setAcceptThirdPartyCookies(webView, true)

        webView.addJavascriptInterface(AndroidJsBridge(), "AndroidBridge")

        // Swipe-to-refresh only when scrolled to very top of page
        swipeRefresh.setColorSchemeColors(ContextCompat.getColor(this, R.color.advacon_primary))
        swipeRefresh.setProgressBackgroundColorSchemeColor(Color.WHITE)
        swipeRefresh.setOnChildScrollUpCallback { _, _ ->
            webView.scrollY > 0
        }
        swipeRefresh.setOnRefreshListener {
            if (isNetworkConnected()) {
                webView.reload()
            } else {
                swipeRefresh.isRefreshing = false
                offlineContainer.visibility = View.VISIBLE
            }
        }

        webView.webViewClient = object : WebViewClient() {

            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val uri = request?.url ?: return false
                val scheme = uri.scheme?.lowercase(Locale.ROOT) ?: return false

                // Handle WhatsApp, Telegram, Phone, Email, Maps, and Intent links natively
                if (scheme != "http" && scheme != "https") {
                    return launchExternalUri(uri)
                }

                val host = uri.host?.lowercase(Locale.ROOT) ?: ""
                if (host == "wa.me" ||
                    host == "api.whatsapp.com" ||
                    host == "t.me" ||
                    host.endsWith(".whatsapp.com")
                ) {
                    return launchExternalUri(uri)
                }

                return false
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                super.onPageStarted(view, url, favicon)
                topProgressBar.progress = 10
                topProgressBar.visibility = View.VISIBLE
                injectClientBridge()
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                swipeRefresh.isRefreshing = false
                topProgressBar.visibility = View.GONE
                CookieManager.getInstance().flush()
                injectClientBridge()
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                super.onReceivedError(view, request, error)
                if (request?.isForMainFrame == true) {
                    swipeRefresh.isRefreshing = false
                    topProgressBar.visibility = View.GONE
                    if (!isNetworkConnected()) {
                        offlineContainer.visibility = View.VISIBLE
                    }
                }
            }
        }

        webView.webChromeClient = object : WebChromeClient() {

            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                super.onProgressChanged(view, newProgress)
                topProgressBar.progress = newProgress
                if (newProgress >= 100) {
                    topProgressBar.visibility = View.GONE
                    swipeRefresh.isRefreshing = false
                } else if (topProgressBar.visibility != View.VISIBLE) {
                    topProgressBar.visibility = View.VISIBLE
                }
            }

            override fun onGeolocationPermissionsShowPrompt(
                origin: String?,
                callback: GeolocationPermissions.Callback?
            ) {
                callback?.invoke(origin, isLocationGranted(), false)
            }

            override fun onPermissionRequest(request: PermissionRequest?) {
                if (request == null) return
                runOnUiThread {
                    val grantedResources = mutableListOf<String>()
                    for (res in request.resources) {
                        if (res == PermissionRequest.RESOURCE_VIDEO_CAPTURE && isCameraGranted()) {
                            grantedResources.add(res)
                        } else if (res == PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID) {
                            grantedResources.add(res)
                        }
                    }
                    if (grantedResources.isNotEmpty()) {
                        request.grant(grantedResources.toTypedArray())
                    } else {
                        request.deny()
                    }
                }
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                // Cancel any lingering callback so WebView input never freezes
                fileUploadCallback?.onReceiveValue(null)
                fileUploadCallback = filePathCallback

                val acceptTypes = fileChooserParams?.acceptTypes
                    ?.filter { it.isNotBlank() }
                    ?: emptyList()
                val allowMultiple =
                    fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE

                val acceptsImages = acceptTypes.isEmpty() || acceptTypes.any {
                    it.contains("image", ignoreCase = true) || it == "*/*"
                }

                val extraInitialIntents = mutableListOf<Intent>()

                // Include direct Camera photo capture intent whenever images or all files are accepted
                if (acceptsImages && isCameraGranted()) {
                    createCameraCaptureIntent()?.let { extraInitialIntents.add(it) }
                }

                // File / Gallery Picker Intent (supports .xlsx, .pdf, images, multi-select, etc.)
                val contentIntent = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = if (acceptTypes.size == 1 && acceptTypes[0].contains("/")) {
                        acceptTypes[0]
                    } else {
                        "*/*"
                    }
                    if (acceptTypes.size > 1) {
                        val mimeTypes = acceptTypes.mapNotNull { token ->
                            when {
                                token.contains("/") -> token
                                token.startsWith(".") -> MimeTypeMap.getSingleton()
                                    .getMimeTypeFromExtension(
                                        token.removePrefix(".").lowercase(Locale.ROOT)
                                    )
                                else -> null
                            }
                        }.distinct()
                        if (mimeTypes.isNotEmpty()) {
                            putExtra(Intent.EXTRA_MIME_TYPES, mimeTypes.toTypedArray())
                        }
                    }
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, allowMultiple)
                }

                val chooser = Intent.createChooser(
                    contentIntent,
                    getString(R.string.file_chooser_title)
                )
                if (extraInitialIntents.isNotEmpty()) {
                    chooser.putExtra(
                        Intent.EXTRA_INITIAL_INTENTS,
                        extraInitialIntents.toTypedArray()
                    )
                }

                return try {
                    fileChooserLauncher.launch(chooser)
                    true
                } catch (_: Exception) {
                    fileUploadCallback?.onReceiveValue(null)
                    fileUploadCallback = null
                    pendingCameraPhotoUri = null
                    false
                }
            }
        }

        // Standard HTTP/HTTPS download listener (streams with active WebView session cookies)
        webView.setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
            if (url.isNullOrBlank()) return@setDownloadListener
            if (url.startsWith("blob:") || url.startsWith("data:")) {
                // Handled by injected JS bridge
                return@setDownloadListener
            }
            val suggestedName = URLUtil.guessFileName(url, contentDisposition, mimeType)
            downloadHttpUrlWithCookies(url, userAgent, suggestedName, mimeType)
        }
    }

    /**
     * Injects native JS bridge for:
     * 1) Client-side blob: and data: downloads (ExcelJS .xlsx, jsPDF .pdf, DOCX, PNG QR, CSV, Photo ZIP)
     * 2) navigator.share & navigator.canShare Web Share API (files + links/text) to Android social apps
     * 3) window.print() bridged to Android PrintManager (Save as PDF / Print)
     */
    private fun injectClientBridge() {
        val script = """
            (function() {
              if (window.__advaconBridgeReady) return;
              window.__advaconBridgeReady = true;

              const blobRegistry = new Map();
              if (window.URL && URL.createObjectURL) {
                const origCreate = URL.createObjectURL.bind(URL);
                URL.createObjectURL = function(obj) {
                  const u = origCreate(obj);
                  try {
                    if (obj instanceof Blob) {
                      blobRegistry.set(u, obj);
                      setTimeout(function() { blobRegistry.delete(u); }, 180000);
                    }
                  } catch (_) {}
                  return u;
                };
              }

              function blobToDataUrl(blob) {
                return new Promise(function(resolve, reject) {
                  const r = new FileReader();
                  r.onloadend = function() { resolve(String(r.result || "")); };
                  r.onerror = reject;
                  r.readAsDataURL(blob);
                });
              }

              async function interceptDownload(href, dlAttr) {
                const fileName = (dlAttr && String(dlAttr).trim()) || "ADVACON_Export";
                if (href.startsWith("data:")) {
                  const m = href.match(/^data:([^;,]+)/);
                  const mime = m ? m[1] : "application/octet-stream";
                  window.AndroidBridge.saveBase64File(href, fileName, mime);
                  return true;
                }
                if (href.startsWith("blob:")) {
                  let blob = blobRegistry.get(href);
                  if (!blob) {
                    const resp = await fetch(href);
                    blob = await resp.blob();
                  }
                  const dataUrl = await blobToDataUrl(blob);
                  window.AndroidBridge.saveBase64File(
                    dataUrl,
                    fileName,
                    blob.type || "application/octet-stream"
                  );
                  return true;
                }
                return false;
              }

              const origClick = HTMLAnchorElement.prototype.click;
              HTMLAnchorElement.prototype.click = function() {
                try {
                  const href = this.href || this.getAttribute("href") || "";
                  const hasDl = this.hasAttribute("download");
                  const dlName = this.getAttribute("download") || "ADVACON_Export";
                  if (href.startsWith("blob:") || (href.startsWith("data:") && hasDl)) {
                    interceptDownload(href, dlName);
                    return;
                  }
                } catch (_) {}
                return origClick.apply(this, arguments);
              };

              document.addEventListener("click", function(e) {
                const a = e.target && e.target.closest ? e.target.closest("a") : null;
                if (!a) return;
                const href = a.href || a.getAttribute("href") || "";
                const hasDl = a.hasAttribute("download");
                const dlName = a.getAttribute("download") || "ADVACON_Export";
                if (href.startsWith("blob:") || (href.startsWith("data:") && hasDl)) {
                  e.preventDefault();
                  e.stopPropagation();
                  interceptDownload(href, dlName);
                }
              }, true);

              window.print = function() {
                if (window.AndroidBridge && window.AndroidBridge.printPage) {
                  window.AndroidBridge.printPage();
                }
              };

              navigator.canShare = function() { return true; };
              navigator.share = async function(data) {
                if (!data) return;
                if (data.files && data.files.length > 0) {
                  const f = data.files[0];
                  const dataUrl = await blobToDataUrl(f);
                  window.AndroidBridge.shareBase64File(
                    dataUrl,
                    f.name || "ADVACON_File",
                    f.type || "application/octet-stream",
                    data.title || document.title || "ADVACON Smart Operations",
                    data.text || ""
                  );
                  return;
                }
                window.AndroidBridge.shareText(
                  data.title || document.title || "ADVACON Smart Operations",
                  data.text || "",
                  data.url || window.location.href
                );
              };
            })();
        """.trimIndent()

        webView.evaluateJavascript(script, null)
    }

    private fun createCameraCaptureIntent(): Intent? {
        return try {
            val dir = File(cacheDir, "camera_uploads").apply { mkdirs() }
            val stamp = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
            val photoFile = File(dir, "ADVACON_CAM_$stamp.jpg")
            val uri = FileProvider.getUriForFile(
                this,
                "$packageName.fileprovider",
                photoFile
            )
            pendingCameraPhotoUri = uri
            Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                putExtra(MediaStore.EXTRA_OUTPUT, uri)
                addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
        } catch (_: Exception) {
            pendingCameraPhotoUri = null
            null
        }
    }

    private fun downloadHttpUrlWithCookies(
        urlStr: String,
        userAgent: String?,
        suggestedName: String?,
        mimeType: String?
    ) {
        Toast.makeText(this, getString(R.string.download_started), Toast.LENGTH_SHORT).show()
        val cookie = CookieManager.getInstance().getCookie(urlStr)

        ioExecutor.execute {
            try {
                val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 20000
                    readTimeout = 45000
                    instanceFollowRedirects = true
                    if (!userAgent.isNullOrBlank()) {
                        setRequestProperty("User-Agent", userAgent)
                    }
                    if (!cookie.isNullOrBlank()) {
                        setRequestProperty("Cookie", cookie)
                    }
                }
                conn.connect()
                val resolvedMime = conn.contentType?.substringBefore(";")?.trim()
                    ?.takeIf { it.isNotBlank() }
                    ?: mimeType
                    ?: "application/octet-stream"
                val disposition = conn.getHeaderField("Content-Disposition")
                val finalName = URLUtil.guessFileName(
                    urlStr,
                    disposition,
                    resolvedMime
                ).takeIf { it.isNotBlank() } ?: suggestedName ?: "ADVACON_Download"

                val bytes = conn.inputStream.use { it.readBytes() }
                conn.disconnect()

                val saved = persistExportedBytes(bytes, finalName, resolvedMime)
                runOnUiThread {
                    if (!isFinishing && saved != null) {
                        showDownloadedFileActionDialog(saved.first, saved.second, saved.third)
                    } else if (!isFinishing) {
                        Toast.makeText(
                            this,
                            getString(R.string.download_failed),
                            Toast.LENGTH_LONG
                        ).show()
                    }
                }
            } catch (_: Exception) {
                runOnUiThread {
                    if (!isFinishing) {
                        Toast.makeText(
                            this,
                            getString(R.string.download_failed),
                            Toast.LENGTH_LONG
                        ).show()
                    }
                }
            }
        }
    }

    private fun persistExportedBytes(
        bytes: ByteArray,
        rawFileName: String,
        rawMimeType: String?
    ): Triple<Uri, String, String>? {
        return try {
            var cleanName = rawFileName
                .replace(Regex("[\\\\/:*?\"<>|\\x00-\\x1F]"), "_")
                .trim()
                .ifBlank { "ADVACON_Export" }

            val resolvedMime = resolveMimeType(cleanName, rawMimeType)
            if (!cleanName.contains('.')) {
                val ext = extensionForMime(resolvedMime)
                if (!ext.isNullOrBlank()) {
                    cleanName = "$cleanName.$ext"
                }
            }

            // 1. Save to public Downloads/ADVACON so user can find it in phone Files/Downloads app
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, cleanName)
                    put(MediaStore.Downloads.MIME_TYPE, resolvedMime)
                    put(
                        MediaStore.Downloads.RELATIVE_PATH,
                        "${Environment.DIRECTORY_DOWNLOADS}/ADVACON"
                    )
                    put(MediaStore.Downloads.IS_PENDING, 1)
                }
                val resolver = contentResolver
                val itemUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                if (itemUri != null) {
                    resolver.openOutputStream(itemUri)?.use { out ->
                        out.write(bytes)
                        out.flush()
                    }
                    values.clear()
                    values.put(MediaStore.Downloads.IS_PENDING, 0)
                    resolver.update(itemUri, values, null, null)
                }
            } else {
                @Suppress("DEPRECATION")
                val downloadsDir = File(
                    Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
                    "ADVACON"
                ).apply { mkdirs() }
                val dest = File(downloadsDir, cleanName)
                FileOutputStream(dest).use { out ->
                    out.write(bytes)
                    out.flush()
                }
                MediaScannerConnection.scanFile(
                    this,
                    arrayOf(dest.absolutePath),
                    arrayOf(resolvedMime),
                    null
                )
            }

            // 2. Write shareable FileProvider copy in cacheDir/shared_exports for universal social sharing
            val shareDir = File(cacheDir, "shared_exports").apply { mkdirs() }
            val shareFile = File(shareDir, cleanName)
            FileOutputStream(shareFile).use { out ->
                out.write(bytes)
                out.flush()
            }
            val providerUri = FileProvider.getUriForFile(
                this,
                "$packageName.fileprovider",
                shareFile
            )
            Triple(providerUri, cleanName, resolvedMime)
        } catch (_: Exception) {
            null
        }
    }

    private fun resolveMimeType(fileName: String, rawMime: String?): String {
        val ext = fileName.substringAfterLast('.', "").lowercase(Locale.ROOT)
        if (ext.isNotEmpty()) {
            when (ext) {
                "xlsx" -> return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                "xls" -> return "application/vnd.ms-excel"
                "csv" -> return "text/csv"
                "pdf" -> return "application/pdf"
                "docx" -> return "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                "png" -> return "image/png"
                "jpg", "jpeg" -> return "image/jpeg"
                "zip" -> return "application/zip"
            }
            MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext)?.let { return it }
        }
        return rawMime?.takeIf { it.isNotBlank() && it != "*/*" } ?: "application/octet-stream"
    }

    private fun extensionForMime(mime: String): String? {
        return when (mime.lowercase(Locale.ROOT)) {
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" -> "xlsx"
            "application/pdf" -> "pdf"
            "text/csv" -> "csv"
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document" -> "docx"
            "image/png" -> "png"
            "image/jpeg" -> "jpg"
            "application/zip" -> "zip"
            else -> MimeTypeMap.getSingleton().getExtensionFromMimeType(mime)
        }
    }

    private fun showDownloadedFileActionDialog(
        fileUri: Uri,
        fileName: String,
        mimeType: String
    ) {
        AlertDialog.Builder(this)
            .setTitle(getString(R.string.download_saved_title))
            .setMessage(
                "$fileName\nSaved to Downloads/ADVACON\nتم الحفظ في التنزيلات (Downloads/ADVACON)"
            )
            .setPositiveButton(getString(R.string.download_btn_share)) { _, _ ->
                shareFileToSocialApps(fileUri, mimeType, fileName, "")
            }
            .setNeutralButton(getString(R.string.download_btn_open)) { _, _ ->
                openFileExternally(fileUri, mimeType)
            }
            .setNegativeButton(getString(R.string.download_btn_close), null)
            .show()
    }

    private fun shareFileToSocialApps(
        fileUri: Uri,
        mimeType: String,
        title: String,
        captionText: String
    ) {
        try {
            val sendIntent = Intent(Intent.ACTION_SEND).apply {
                type = mimeType.ifBlank { "*/*" }
                putExtra(Intent.EXTRA_STREAM, fileUri)
                if (title.isNotBlank()) {
                    putExtra(Intent.EXTRA_SUBJECT, title)
                }
                if (captionText.isNotBlank()) {
                    putExtra(Intent.EXTRA_TEXT, captionText)
                }
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            startActivity(
                Intent.createChooser(sendIntent, getString(R.string.share_chooser_title))
            )
        } catch (_: Exception) {
            Toast.makeText(this, getString(R.string.download_failed), Toast.LENGTH_SHORT).show()
        }
    }

    private fun sharePlainTextToSocialApps(title: String, text: String, url: String) {
        val combined = listOf(title.trim(), text.trim(), url.trim())
            .filter { it.isNotEmpty() }
            .distinct()
            .joinToString("\n")
        if (combined.isBlank()) return

        val sendIntent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            if (title.isNotBlank()) {
                putExtra(Intent.EXTRA_SUBJECT, title)
            }
            putExtra(Intent.EXTRA_TEXT, combined)
        }
        startActivity(
            Intent.createChooser(sendIntent, getString(R.string.share_chooser_title))
        )
    }

    private fun openFileExternally(fileUri: Uri, mimeType: String) {
        try {
            val viewIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(fileUri, mimeType.ifBlank { "*/*" })
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(Intent.createChooser(viewIntent, getString(R.string.download_btn_open)))
        } catch (_: ActivityNotFoundException) {
            shareFileToSocialApps(fileUri, mimeType, "", "")
        }
    }

    private fun launchExternalUri(uri: Uri): Boolean {
        return try {
            if (uri.scheme.equals("intent", ignoreCase = true)) {
                val parsed = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME)
                if (parsed != null) {
                    startActivity(parsed)
                    return true
                }
            }
            val externalIntent = Intent(Intent.ACTION_VIEW, uri).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(externalIntent)
            true
        } catch (_: Exception) {
            false
        }
    }

    // =========================================================================
    // 3. DRAGGABLE QUICK-SHARE BUTTON (Share Screen Image or Link to WhatsApp/Social)
    // =========================================================================

    @SuppressLint("ClickableViewAccessibility")
    private fun setupDraggableQuickShareButton() {
        val touchSlop = ViewConfiguration.get(this).scaledTouchSlop
        var downRawX = 0f
        var downRawY = 0f
        var dX = 0f
        var dY = 0f
        var isDragging = false

        fabQuickShare.setOnTouchListener { view, event ->
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    downRawX = event.rawX
                    downRawY = event.rawY
                    dX = view.x - event.rawX
                    dY = view.y - event.rawY
                    isDragging = false
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val moveX = abs(event.rawX - downRawX)
                    val moveY = abs(event.rawY - downRawY)
                    if (isDragging || moveX > touchSlop || moveY > touchSlop) {
                        isDragging = true
                        val parent = view.parent as? View
                        if (parent != null) {
                            val maxX = (parent.width - view.width).toFloat().coerceAtLeast(0f)
                            val maxY = (parent.height - view.height).toFloat().coerceAtLeast(0f)
                            view.x = (event.rawX + dX).coerceIn(0f, maxX)
                            view.y = (event.rawY + dY).coerceIn(0f, maxY)
                        }
                    }
                    true
                }
                MotionEvent.ACTION_UP -> {
                    if (!isDragging) {
                        showQuickShareDialog()
                    }
                    true
                }
                else -> false
            }
        }
    }

    private fun showQuickShareDialog() {
        if (!webViewInitialized) return
        val options = arrayOf(
            getString(R.string.quick_share_screenshot),
            getString(R.string.quick_share_link)
        )
        AlertDialog.Builder(this)
            .setTitle(getString(R.string.quick_share_title))
            .setItems(options) { _, which ->
                if (which == 0) {
                    captureAndShareCurrentScreen()
                } else {
                    val title = webView.title ?: getString(R.string.app_name)
                    val url = webView.url ?: NotificationScheduler.URL_HOME
                    sharePlainTextToSocialApps(title, "", url)
                }
            }
            .show()
    }

    private fun captureAndShareCurrentScreen() {
        if (webView.width <= 0 || webView.height <= 0) return
        try {
            val bitmap = Bitmap.createBitmap(
                webView.width,
                webView.height,
                Bitmap.Config.ARGB_8888
            )
            val canvas = Canvas(bitmap)
            canvas.drawColor(Color.WHITE)
            webView.draw(canvas)

            val title = webView.title ?: getString(R.string.app_name)
            val pageUrl = webView.url ?: NotificationScheduler.URL_HOME

            ioExecutor.execute {
                try {
                    val dir = File(cacheDir, "shared_exports").apply { mkdirs() }
                    val stamp = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
                    val outFile = File(dir, "ADVACON_Report_$stamp.png")
                    FileOutputStream(outFile).use { out ->
                        bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
                        out.flush()
                    }
                    bitmap.recycle()
                    val uri = FileProvider.getUriForFile(
                        this,
                        "$packageName.fileprovider",
                        outFile
                    )
                    runOnUiThread {
                        if (!isFinishing) {
                            shareFileToSocialApps(
                                fileUri = uri,
                                mimeType = "image/png",
                                title = title,
                                captionText = "$title\n$pageUrl"
                            )
                        }
                    }
                } catch (_: Exception) {
                    bitmap.recycle()
                }
            }
        } catch (_: Exception) {
            Toast.makeText(this, getString(R.string.download_failed), Toast.LENGTH_SHORT).show()
        }
    }

    // =========================================================================
    // 4. JAVASCRIPT INTERFACE BRIDGE
    // =========================================================================

    inner class AndroidJsBridge {

        @JavascriptInterface
        fun saveBase64File(dataUrlOrBase64: String?, fileName: String?, mimeType: String?) {
            if (dataUrlOrBase64.isNullOrBlank()) return
            ioExecutor.execute {
                try {
                    val base64Payload = dataUrlOrBase64.substringAfter("base64,", dataUrlOrBase64)
                    val bytes = Base64.decode(base64Payload, Base64.DEFAULT)
                    val saved = persistExportedBytes(
                        bytes = bytes,
                        rawFileName = fileName ?: "ADVACON_Export",
                        rawMimeType = mimeType
                    )
                    runOnUiThread {
                        if (!isFinishing && saved != null) {
                            showDownloadedFileActionDialog(saved.first, saved.second, saved.third)
                        } else if (!isFinishing) {
                            Toast.makeText(
                                this@MainActivity,
                                getString(R.string.download_failed),
                                Toast.LENGTH_LONG
                            ).show()
                        }
                    }
                } catch (_: Exception) {
                    runOnUiThread {
                        if (!isFinishing) {
                            Toast.makeText(
                                this@MainActivity,
                                getString(R.string.download_failed),
                                Toast.LENGTH_LONG
                            ).show()
                        }
                    }
                }
            }
        }

        @JavascriptInterface
        fun shareBase64File(
            dataUrlOrBase64: String?,
            fileName: String?,
            mimeType: String?,
            title: String?,
            text: String?
        ) {
            if (dataUrlOrBase64.isNullOrBlank()) return
            ioExecutor.execute {
                try {
                    val base64Payload = dataUrlOrBase64.substringAfter("base64,", dataUrlOrBase64)
                    val bytes = Base64.decode(base64Payload, Base64.DEFAULT)
                    val saved = persistExportedBytes(
                        bytes = bytes,
                        rawFileName = fileName ?: "ADVACON_Share",
                        rawMimeType = mimeType
                    )
                    runOnUiThread {
                        if (!isFinishing && saved != null) {
                            shareFileToSocialApps(
                                fileUri = saved.first,
                                mimeType = saved.third,
                                title = title ?: saved.second,
                                captionText = text ?: ""
                            )
                        }
                    }
                } catch (_: Exception) {
                    // Ignored
                }
            }
        }

        @JavascriptInterface
        fun shareText(title: String?, text: String?, url: String?) {
            runOnUiThread {
                if (!isFinishing) {
                    sharePlainTextToSocialApps(title ?: "", text ?: "", url ?: "")
                }
            }
        }

        @JavascriptInterface
        fun printPage() {
            runOnUiThread {
                if (!isFinishing && webViewInitialized) {
                    val pm = getSystemService(Context.PRINT_SERVICE) as? PrintManager ?: return@runOnUiThread
                    val jobName = "ADVACON_${System.currentTimeMillis()}"
                    val adapter = webView.createPrintDocumentAdapter(jobName)
                    pm.print(jobName, adapter, PrintAttributes.Builder().build())
                }
            }
        }
    }

    // =========================================================================
    // 5. BACK NAVIGATION & NETWORK HELPERS
    // =========================================================================

    private fun setupBackNavigation() {
        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    if (!areAllMandatoryPermissionsGranted()) {
                        // Never bypass permission gate; close app if user presses Back
                        finish()
                        return
                    }
                    if (webViewInitialized && webView.canGoBack()) {
                        webView.goBack()
                    } else {
                        finish()
                    }
                }
            }
        )
    }

    private fun isNetworkConnected(): Boolean {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            ?: return true
        val network = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(network) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }
}
