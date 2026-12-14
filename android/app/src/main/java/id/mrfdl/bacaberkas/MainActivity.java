package id.mrfdl.bacaberkas;

import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();
    private String pendingPayloadJson = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        handleIncomingIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingIntent(intent);
    }

    @Override
    public void onDestroy() {
        ioExecutor.shutdownNow();
        super.onDestroy();
    }

    private void handleIncomingIntent(Intent intent) {
        if (intent == null) return;
        if (!Intent.ACTION_VIEW.equals(intent.getAction())) return;

        final Uri uri = intent.getData();
        if (uri == null) return;

        final String fallbackMime = intent.getType();

        ioExecutor.execute(() -> {
            try {
                ContentResolver resolver = getContentResolver();
                String fileName = resolveFileName(resolver, uri);
                String mimeType = resolver.getType(uri);
                if (mimeType == null || mimeType.isEmpty()) {
                    mimeType = (fallbackMime != null && !fallbackMime.isEmpty())
                        ? fallbackMime
                        : "application/octet-stream";
                }

                byte[] bytes;
                try (InputStream is = resolver.openInputStream(uri)) {
                    if (is == null) return;
                    ByteArrayOutputStream buffer = new ByteArrayOutputStream();
                    byte[] chunk = new byte[16384];
                    int nRead;
                    while ((nRead = is.read(chunk, 0, chunk.length)) != -1) {
                        buffer.write(chunk, 0, nRead);
                    }
                    bytes = buffer.toByteArray();
                }

                if (bytes.length == 0) return;

                String base64 = Base64.encodeToString(bytes, Base64.NO_WRAP);
                JSONObject detail = new JSONObject();
                detail.put("name", fileName);
                detail.put("type", mimeType);
                detail.put("base64", base64);

                pendingPayloadJson = detail.toString();
                dispatchToWebViewWithRetry(pendingPayloadJson, 0);
            } catch (Exception ignored) {
                // Ignore unreadable URI errors safely
            }
        });
    }

    private void dispatchToWebViewWithRetry(final String jsonPayload, final int attempt) {
        runOnUiThread(() -> {
            WebView webView = getBridge() != null ? getBridge().getWebView() : null;
            if (webView == null) {
                if (attempt < 15) {
                    new android.os.Handler(getMainLooper()).postDelayed(
                        () -> dispatchToWebViewWithRetry(jsonPayload, attempt + 1),
                        250
                    );
                }
                return;
            }

            String js =
                "(function(){try{var d=" +
                jsonPayload +
                ";window.__BACABERKAS_INCOMING_FILE__=d;" +
                "window.dispatchEvent(new CustomEvent('bacaberkas:incoming-file',{detail:d}));" +
                "}catch(e){}})();";

            webView.evaluateJavascript(js, null);

            // On cold start, also re-dispatch shortly after in case React hydrated slightly later
            if (attempt < 3) {
                new android.os.Handler(getMainLooper()).postDelayed(
                    () -> {
                        if (pendingPayloadJson != null) {
                            WebView wv = getBridge() != null ? getBridge().getWebView() : null;
                            if (wv != null) {
                                wv.evaluateJavascript(js, null);
                            }
                        }
                    },
                    attempt == 0 ? 700 : 1500
                );
            }
        });
    }

    private String resolveFileName(ContentResolver resolver, Uri uri) {
        String name = null;
        if ("content".equals(uri.getScheme())) {
            try (Cursor cursor = resolver.query(uri, null, null, null, null)) {
                if (cursor != null && cursor.moveToFirst()) {
                    int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                    if (idx >= 0) {
                        name = cursor.getString(idx);
                    }
                }
            } catch (Exception ignored) {
                // fallback below
            }
        }
        if (name == null || name.isEmpty()) {
            String path = uri.getLastPathSegment();
            if (path != null && !path.isEmpty()) {
                int slash = path.lastIndexOf('/');
                name = slash >= 0 ? path.substring(slash + 1) : path;
            }
        }
        return (name == null || name.isEmpty()) ? "dokumen-masuk" : name;
    }
}
