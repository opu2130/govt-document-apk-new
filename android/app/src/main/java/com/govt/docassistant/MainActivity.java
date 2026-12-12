package com.govt.docassistant;

import android.app.DownloadManager;
import android.content.Context;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.util.Base64;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.URLUtil;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.EdgeToEdge;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeFileBridgePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (view, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars()
                        | WindowInsetsCompat.Type.displayCutout()
                        | WindowInsetsCompat.Type.ime()
                );
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
        }

        configureWebViewForDocsAndFonts();
    }

    private void configureWebViewForDocsAndFonts() {
        if (this.bridge == null || this.bridge.getWebView() == null) {
            return;
        }
        WebView webView = this.bridge.getWebView();
        WebSettings settings = webView.getSettings();
        settings.setDefaultTextEncodingName("UTF-8");

        webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> {
            if (url == null || url.isEmpty()) {
                return;
            }
            String guessedName = URLUtil.guessFileName(url, contentDisposition, mimeType);
            String safeName = NativeFileBridgePlugin.sanitizeFileName(guessedName);
            String safeMime = (mimeType == null || mimeType.isEmpty()) ? "application/octet-stream" : mimeType;

            if (url.startsWith("data:")) {
                handleDataUrlDownload(url, safeName, safeMime);
            } else if (url.startsWith("blob:")) {
                handleBlobUrlDownload(webView, url, safeName, safeMime);
            } else if (url.startsWith("http://") || url.startsWith("https://")) {
                handleHttpDownload(url, userAgent, contentDisposition, safeName, safeMime);
            }
        });
    }

    private void handleDataUrlDownload(String dataUrl, String fileName, String fallbackMime) {
        try {
            int commaIdx = dataUrl.indexOf(',');
            if (commaIdx == -1) {
                return;
            }
            String header = dataUrl.substring(5, commaIdx);
            String payload = dataUrl.substring(commaIdx + 1);
            boolean isBase64 = header.endsWith(";base64");
            String mime = header.split(";")[0];
            if (mime.isEmpty()) {
                mime = fallbackMime;
            }
            byte[] bytes = isBase64
                ? Base64.decode(payload, Base64.DEFAULT)
                : Uri.decode(payload).getBytes(StandardCharsets.UTF_8);

            NativeFileBridgePlugin.SavedFileResult saved =
                NativeFileBridgePlugin.saveBytesToDownloads(this, fileName, mime, bytes);
            Toast.makeText(
                this,
                "Downloads ফোল্ডারে সংরক্ষিত হয়েছে: " + saved.fileName,
                Toast.LENGTH_LONG
            ).show();
        } catch (Exception e) {
            Toast.makeText(this, "ফাইল সংরক্ষণ ব্যর্থ হয়েছে: " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
    }

    private void handleBlobUrlDownload(WebView webView, String blobUrl, String fileName, String mimeType) {
        String js =
            "(async function(){try{" +
            "const res=await fetch(" + JSONObject.quote(blobUrl) + ");" +
            "const blob=await res.blob();" +
            "const reader=new FileReader();" +
            "reader.onloadend=function(){" +
            "const dataUrl=reader.result||'';" +
            "const base64=String(dataUrl).split(',')[1]||'';" +
            "if(window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.NativeFileBridge){" +
            "window.Capacitor.Plugins.NativeFileBridge.saveFile({" +
            "fileName:" + JSONObject.quote(fileName) + "," +
            "mimeType:blob.type||" + JSONObject.quote(mimeType) + "," +
            "base64Data:base64" +
            "});}" +
            "};" +
            "reader.readAsDataURL(blob);" +
            "}catch(e){console.error('Blob download bridge error:',e);}})();";
        webView.evaluateJavascript(js, null);
    }

    private void handleHttpDownload(
        String url,
        String userAgent,
        String contentDisposition,
        String fileName,
        String mimeType
    ) {
        try {
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
            request.setMimeType(mimeType);
            String cookies = CookieManager.getInstance().getCookie(url);
            if (cookies != null) {
                request.addRequestHeader("cookie", cookies);
            }
            if (userAgent != null) {
                request.addRequestHeader("User-Agent", userAgent);
            }
            request.setTitle(fileName);
            request.setDescription("Downloading file...");
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);

            DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm != null) {
                dm.enqueue(request);
                Toast.makeText(this, "ডাউনলোড শুরু হয়েছে: " + fileName, Toast.LENGTH_SHORT).show();
            }
        } catch (Exception e) {
            Toast.makeText(this, "ডাউনলোড ব্যর্থ হয়েছে: " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
    }
}
