package com.govt.docassistant;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.text.TextUtils;
import android.util.Base64;
import android.webkit.WebView;
import android.widget.Toast;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;

@CapacitorPlugin(
    name = "NativeFileBridge",
    permissions = {
        @Permission(
            alias = "storage",
            strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE }
        )
    }
)
public class NativeFileBridgePlugin extends Plugin {

    @PluginMethod
    public void saveFile(PluginCall call) {
        String fileName = call.getString("fileName");
        String base64Data = call.getString("base64Data");
        String mimeType = call.getString("mimeType", "application/octet-stream");

        if (TextUtils.isEmpty(fileName) || TextUtils.isEmpty(base64Data)) {
            call.reject("fileName and base64Data are required.");
            return;
        }

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q && getPermissionState("storage") != PermissionState.GRANTED) {
            requestPermissionForAlias("storage", call, "storagePermsCallback");
            return;
        }

        executeSaveFile(call, fileName, mimeType, base64Data);
    }

    @PermissionCallback
    private void storagePermsCallback(PluginCall call) {
        String fileName = call.getString("fileName");
        String base64Data = call.getString("base64Data");
        String mimeType = call.getString("mimeType", "application/octet-stream");
        executeSaveFile(call, fileName, mimeType, base64Data);
    }

    private void executeSaveFile(PluginCall call, String rawFileName, String mimeType, String rawBase64) {
        try {
            String cleanBase64 = stripDataUrlPrefix(rawBase64);
            byte[] fileBytes = Base64.decode(cleanBase64, Base64.DEFAULT);
            String safeFileName = sanitizeFileName(rawFileName);
            String safeMime = TextUtils.isEmpty(mimeType) ? "application/octet-stream" : mimeType;

            SavedFileResult result = saveBytesToDownloads(getContext(), safeFileName, safeMime, fileBytes);

            getActivity().runOnUiThread(() ->
                Toast.makeText(
                    getContext(),
                    "Downloads ফোল্ডারে সংরক্ষিত হয়েছে: " + result.fileName,
                    Toast.LENGTH_LONG
                ).show()
            );

            JSObject ret = new JSObject();
            ret.put("saved", true);
            ret.put("fileName", result.fileName);
            ret.put("uri", result.uri);
            ret.put("location", result.location);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to save file: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void printWebView(PluginCall call) {
        String rawJobName = call.getString("jobName", "Govt_Document");
        String safeJobName = sanitizeFileName(rawJobName);

        getActivity().runOnUiThread(() -> {
            WebView webView = getBridge() != null ? getBridge().getWebView() : null;
            PrintManager printManager = (PrintManager) getContext().getSystemService(Context.PRINT_SERVICE);
            if (webView == null || printManager == null) {
                call.reject("Android PrintManager is unavailable.");
                return;
            }
            try {
                PrintDocumentAdapter adapter = webView.createPrintDocumentAdapter(safeJobName);
                PrintAttributes attributes = new PrintAttributes.Builder()
                    .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                    .build();
                printManager.print(safeJobName, adapter, attributes);

                JSObject ret = new JSObject();
                ret.put("started", true);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Failed to open print dialog: " + e.getMessage(), e);
            }
        });
    }

    static SavedFileResult saveBytesToDownloads(
        Context context,
        String safeFileName,
        String mimeType,
        byte[] bytes
    ) throws IOException {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, safeFileName);
            values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
            values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            values.put(MediaStore.Downloads.IS_PENDING, 1);

            ContentResolver resolver = context.getContentResolver();
            Uri itemUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (itemUri == null) {
                throw new IOException("Unable to create MediaStore download entry.");
            }
            try (OutputStream out = resolver.openOutputStream(itemUri)) {
                if (out == null) {
                    throw new IOException("Unable to open output stream for download.");
                }
                out.write(bytes);
                out.flush();
            } catch (IOException | RuntimeException e) {
                resolver.delete(itemUri, null, null);
                throw e;
            }
            values.clear();
            values.put(MediaStore.Downloads.IS_PENDING, 0);
            resolver.update(itemUri, values, null, null);

            return new SavedFileResult(safeFileName, itemUri.toString(), "Downloads");
        } else {
            File downloadsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
            if (downloadsDir == null || (!downloadsDir.exists() && !downloadsDir.mkdirs())) {
                downloadsDir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            }
            if (downloadsDir == null) {
                downloadsDir = context.getFilesDir();
            }
            File target = resolveUniqueFile(downloadsDir, safeFileName);
            try (FileOutputStream fos = new FileOutputStream(target)) {
                fos.write(bytes);
                fos.flush();
            } catch (IOException e) {
                // Fallback to app-specific external Downloads if public directory write was denied
                File fallbackDir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                if (fallbackDir == null) {
                    throw e;
                }
                if (!fallbackDir.exists()) {
                    fallbackDir.mkdirs();
                }
                target = resolveUniqueFile(fallbackDir, safeFileName);
                try (FileOutputStream fallbackFos = new FileOutputStream(target)) {
                    fallbackFos.write(bytes);
                    fallbackFos.flush();
                }
            }
            MediaScannerConnection.scanFile(
                context,
                new String[] { target.getAbsolutePath() },
                new String[] { mimeType },
                null
            );
            return new SavedFileResult(target.getName(), Uri.fromFile(target).toString(), "Downloads");
        }
    }

    private static File resolveUniqueFile(File directory, String fileName) {
        File candidate = new File(directory, fileName);
        if (!candidate.exists()) {
            return candidate;
        }
        int dotIndex = fileName.lastIndexOf('.');
        String base = dotIndex > 0 ? fileName.substring(0, dotIndex) : fileName;
        String ext = dotIndex > 0 ? fileName.substring(dotIndex) : "";
        int counter = 1;
        while (candidate.exists() && counter < 1000) {
            candidate = new File(directory, base + " (" + counter + ")" + ext);
            counter++;
        }
        return candidate;
    }

    static String sanitizeFileName(String rawName) {
        String name = rawName == null ? "" : rawName.trim();
        name = name.replaceAll("[\\\\/:*?\"<>|\\x00-\\x1F]", "_");
        if (name.isEmpty() || ".".equals(name) || "..".equals(name)) {
            return "document";
        }
        return name;
    }

    private static String stripDataUrlPrefix(String input) {
        int commaIdx = input.indexOf(',');
        if (input.startsWith("data:") && commaIdx != -1) {
            return input.substring(commaIdx + 1);
        }
        return input;
    }

    static final class SavedFileResult {
        final String fileName;
        final String uri;
        final String location;

        SavedFileResult(String fileName, String uri, String location) {
            this.fileName = fileName;
            this.uri = uri;
            this.location = location;
        }
    }
}
