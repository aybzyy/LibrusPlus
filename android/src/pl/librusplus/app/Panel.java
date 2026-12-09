package pl.librusplus.app;

import android.app.*;
import android.app.job.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.*;
import android.webkit.*;
import android.widget.*;
import android.view.*;
import android.net.Uri;
import java.util.concurrent.*;
import java.util.Arrays;
import org.json.JSONObject;

public class Panel extends Activity {
    private static final String HOME = "https://panel.librusplus.invalid/";
    private WebView panel, loginView;
    private LinearLayout root, loginBox;
    private final ExecutorService pool = Executors.newFixedThreadPool(4);

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setOnApplyWindowInsetsListener((view,insets) -> {
            view.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
            return insets;
        });
        setContentView(root);
        panel = new WebView(this);
        root.addView(panel,-1,-1);
        configure(panel);
        panel.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        panel.getSettings().setDomStorageEnabled(true);
        panel.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest req) { return true; }
            @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest req) {
                String url = req.getUrl().toString();
                if (url.startsWith(HOME)) {
                    String file = url.substring(HOME.length());
                    if (Arrays.asList("index.html","style.css","app.js","diary.js","icon.svg").contains(file)) {
                        String mime = file.endsWith(".svg") ? "image/svg+xml" : file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : "text/html";
                        try { return new WebResourceResponse(mime,"UTF-8",getAssets().open(file)); }
                        catch (Exception ignored) {}
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",null);
            }
        });
        panel.addJavascriptInterface(new Bridge(),"Phone");
        panel.loadUrl(HOME+"index.html");
    }
    private void configure(WebView web) {
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setDomStorageEnabled(true);
    }
    public final class Bridge {
        @JavascriptInterface public boolean started() { return getPreferences(0).getBoolean("started",false); }
        @JavascriptInterface public void login() { runOnUiThread(() -> openPortal(false)); }
        @JavascriptInterface public void openMailbox() { runOnUiThread(() -> openPortal(true)); }
        @JavascriptInterface public void logout() { runOnUiThread(() -> {
            getSystemService(JobScheduler.class).cancel(Watch.JOB);
            getSharedPreferences("watch",0).edit().clear().commit();
            getPreferences(0).edit().clear().apply();
            Session.clear(Panel.this);
            CookieManager.getInstance().removeAllCookies(done -> CookieManager.getInstance().flush());
            WebStorage.getInstance().deleteAllData();
        }); }
        @JavascriptInterface public boolean backgroundEnabled() {
            return getSystemService(JobScheduler.class).getPendingJob(Watch.JOB) != null;
        }
        @JavascriptInterface public void enableBackground() { runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED)
                requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},1);
            else schedule();
        }); }
        @JavascriptInterface public void read(int id,String endpoint) {
            pool.execute(() -> {
                String result = "null", error = "null";
                try { result = DiaryApi.read(Panel.this,endpoint).toString(); }
                catch (Exception e) {
                    String reason = e.getMessage();
                    if (Arrays.asList("LOGIN","NO_SESSION","ACCESS_DENIED","Zapisana sesja jest chwilowo niedostępna.").contains(reason))
                        error = JSONObject.quote(reason);
                    else error = JSONObject.quote("Nie udało się odczytać danych z LIBRUS.");
                }
                String js = "window.phoneResult("+id+","+result+","+error+")";
                runOnUiThread(() -> { if (!isDestroyed()) panel.evaluateJavascript(js,null); });
            });
        }
    }
    private void schedule() {
        JobInfo job = new JobInfo.Builder(Watch.JOB,new ComponentName(this,Watch.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPeriodic(15*60*1000L).build();
        getSystemService(JobScheduler.class).schedule(job);
        panel.evaluateJavascript("window.refreshDiary()",null);
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results) {
        super.onRequestPermissionsResult(code,permissions,results);
        if (code == 1 && results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) schedule();
    }
    private void openPortal(boolean mailbox) {
        if (loginBox != null) return;
        if (!mailbox) Session.clear(this);
        getPreferences(0).edit().putBoolean("started",true).apply();
        panel.setVisibility(View.GONE);
        loginBox = new LinearLayout(this);
        loginBox.setOrientation(LinearLayout.VERTICAL);
        root.addView(loginBox,-1,-1);
        Button done = new Button(this);
        done.setText("Wróć do panelu");
        done.setOnClickListener(v -> closeLogin());
        loginBox.addView(done);
        TextView address = new TextView(this);
        loginBox.addView(address);
        loginView = new WebView(this);
        configure(loginView);
        loginView.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_YES);
        loginBox.addView(loginView,-1,-1);
        loginView.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest req) {
                Uri u = req.getUrl();
                String h = u.getHost();
                return !"https".equals(u.getScheme()) || h == null || !(h.equals("librus.pl") || h.endsWith(".librus.pl"));
            }
            @Override public void onPageStarted(WebView w,String url,android.graphics.Bitmap icon) { address.setText(Uri.parse(url).getHost()); }
        });
        loginView.loadUrl(mailbox ? "https://synergia.librus.pl/wiadomosci3" : "https://synergia.librus.pl/loguj/portalRodzina");
    }
    private void closeLogin() {
        CookieManager.getInstance().flush();
        android.view.autofill.AutofillManager autofill = getSystemService(android.view.autofill.AutofillManager.class);
        if (autofill != null && autofill.isEnabled()) autofill.commit();
        root.removeView(loginBox);
        loginBox.removeAllViews();
        loginView.destroy();
        loginView = null;
        loginBox = null;
        panel.setVisibility(View.VISIBLE);
        panel.evaluateJavascript("window.refreshDiary()",null);
    }
    @Override public void onBackPressed() {
        if (loginBox != null) closeLogin();
        else if (panel.canGoBack()) panel.goBack();
        else super.onBackPressed();
    }
    @Override public void onDestroy() { pool.shutdownNow(); super.onDestroy(); }
}
