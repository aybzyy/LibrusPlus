package pl.librusplus.app;

import android.webkit.CookieManager;
import android.content.Context;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import javax.net.ssl.HttpsURLConnection;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Objects;

final class DiaryApi {
    static JSONObject read(Context ctx,String endpoint) throws Exception {
        if (endpoint.matches("Inbox/(page/[1-9][0-9]{0,4}|message/[a-zA-Z0-9_-]{1,100})")) return inbox(ctx,endpoint,Session.generation());
        if (!endpoint.matches("Grades/Comments/[0-9]{1,15}") && !Arrays.asList("Me","Grades","Subjects","Lessons","Grades/Categories","SchoolNotices","Grades/Comments","Attendances","Attendances/Types","Users").contains(endpoint))
            throw new IOException("Nieznany zasób.");
        String address = "https://synergia.librus.pl/gateway/api/2.0/" + endpoint;
        int epoch = Session.generation();
        CookieManager jar = CookieManager.getInstance();
        String cookie = jar.getCookie(address);
        boolean usingBackup = cookie == null || cookie.isEmpty();
        if (usingBackup) cookie = Session.load(ctx);
        if (cookie == null || cookie.isEmpty()) throw new IOException(endpoint.equals("Me") ? "NO_SESSION" : "Brak sesji modułu.");
        try {
            JSONObject result = get(ctx,address,cookie,epoch);
            if (endpoint.equals("Me") && result.optJSONObject("Me") != null && !usingBackup) {
                String common = jar.getCookie("https://synergia.librus.pl/gateway/api/2.0/");
                Session.save(ctx,epoch,common);
            }
            return result;
        } catch (IOException e) {
            if ("LOGIN".equals(e.getMessage())) {
                if (!endpoint.equals("Me")) throw new IOException("Brak dostępu do modułu.");
                Session.forgetBackup(ctx,epoch);
            }
            throw e;
        }
    }

    private static boolean acceptCookies(Context ctx,HttpsURLConnection con,int epoch) {
        synchronized (Session.class) {
            if (epoch != Session.generation()) return false;
            CookieManager jar = CookieManager.getInstance();
            String address = con.getURL().toString();
            String base = "https://synergia.librus.pl/gateway/api/2.0/";
            String before = jar.getCookie(base);
            boolean changed = false;
            for (Map.Entry<String,List<String>> h : con.getHeaderFields().entrySet()) {
                if (!"Set-Cookie".equalsIgnoreCase(h.getKey())) continue;
                for (String value : h.getValue()) jar.setCookie(address,value);
                changed = true;
            }
            if (changed) {
                jar.flush();
                if (!Objects.equals(before,jar.getCookie(base))) {
                    Session.forgetBackup(ctx,epoch);
                    return true;
                }
            }
            return false;
        }
    }

    private static JSONObject inbox(Context ctx,String endpoint,int epoch) throws Exception {
        String[] parts = endpoint.split("/");
        String address = "https://wiadomosci.librus.pl/api/inbox/messages" +
            (parts[1].equals("page") ? "?page="+parts[2]+"&limit=30" : "/"+parts[2]);
        CookieManager jar = CookieManager.getInstance();
        String cookie = jar.getCookie(address);
        if (cookie != null) {
            try { return get(ctx,address,cookie,epoch); }
            catch (IOException e) { if (!"LOGIN".equals(e.getMessage())) throw e; }
        }
        URL url = new URL("https://synergia.librus.pl/wiadomosci3");
        for (int step=0; step<8; step++) {
            if (!url.getProtocol().equals("https") || !url.getHost().endsWith(".librus.pl")) throw new IOException("Nieznany adres skrzynki.");
            HttpsURLConnection con = (HttpsURLConnection)url.openConnection();
            try {
                con.setInstanceFollowRedirects(false);
                con.setConnectTimeout(8000);
                con.setReadTimeout(8000);
                String scoped = jar.getCookie(url.toString());
                if (scoped != null) con.setRequestProperty("Cookie",scoped);
                int status = con.getResponseCode();
                acceptCookies(ctx,con,epoch);
                String next = con.getHeaderField("Location");
                if (status < 300 || status >= 400 || next == null) break;
                url = new URL(url,next);
            } finally { con.disconnect(); }
        }
        cookie = jar.getCookie(address);
        if (cookie == null) throw new IOException("Skrzynka niedostępna.");
        return get(ctx,address,cookie,epoch);
    }

    static boolean isLoginUrl(URL url) {
        String host = url.getHost();
        String path = url.getPath().toLowerCase(java.util.Locale.ROOT);
        return "https".equals(url.getProtocol()) && host.endsWith(".librus.pl") &&
            (path.contains("/loguj") || path.contains("/login") || path.startsWith("/oauth/authorization"));
    }

    private static JSONObject get(Context ctx,String address,String cookie,int epoch) throws Exception {
        HttpsURLConnection con = (HttpsURLConnection)new URL(address).openConnection();
        try {
            con.setInstanceFollowRedirects(false);
            con.setConnectTimeout(12000);
            con.setReadTimeout(15000);
            con.setRequestProperty("Cookie",cookie);
            con.setRequestProperty("Accept","application/json");
            int status = con.getResponseCode();
            boolean rotated = acceptCookies(ctx,con,epoch);
            String location = con.getHeaderField("Location");
            boolean loginRedirect = status >= 300 && status < 400 && location != null &&
                isLoginUrl(new URL(new URL(address), location));
            if (loginRedirect || status == 401)
                throw new IOException("LOGIN");
            if (status == 403 && address.equals("https://synergia.librus.pl/gateway/api/2.0/Me")) throw new IOException("ACCESS_DENIED");
            if (status != 200) throw new IOException("Błąd połączenia z LIBRUS (" + status + ").");
            if (con.getContentType() == null || !con.getContentType().contains("json"))
                throw new IOException("Nieoczekiwana odpowiedź dziennika.");
            try (BufferedReader r = new BufferedReader(new InputStreamReader(con.getInputStream(),StandardCharsets.UTF_8))) {
                StringBuilder body = new StringBuilder();
                String line;
                while ((line = r.readLine()) != null) body.append(line);
                JSONObject json = new JSONObject(body.toString());
                if (rotated && address.startsWith("https://synergia.librus.pl/gateway/api/2.0/") && !json.has("Error")) {
                    String current = CookieManager.getInstance().getCookie("https://synergia.librus.pl/gateway/api/2.0/");
                    if (current != null && !current.isEmpty()) Session.save(ctx,epoch,current);
                }
                return json;
            }
        } finally { con.disconnect(); }
    }
}
