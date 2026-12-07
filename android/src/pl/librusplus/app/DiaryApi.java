package pl.librusplus.app;

import android.webkit.CookieManager;
import android.content.Context;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import javax.net.ssl.HttpsURLConnection;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

final class DiaryApi {
    static JSONObject read(Context ctx,String endpoint) throws Exception {
        if (endpoint.matches("Inbox/(page/[1-9][0-9]{0,4}|message/[a-zA-Z0-9_-]{1,100})")) return inbox(endpoint);
        if (!endpoint.matches("Grades/Comments/[0-9]{1,15}") && !Arrays.asList("Me","Grades","Subjects","Lessons","Grades/Categories","SchoolNotices","Grades/Comments","Attendances","Attendances/Types","Users").contains(endpoint))
            throw new IOException("Nieznany zasób.");
        String address = "https://synergia.librus.pl/gateway/api/2.0/" + endpoint;
        String cookie = CookieManager.getInstance().getCookie(address);
        int epoch = Session.generation();
        String saved = Session.load(ctx);
        if (cookie != null) {
            try {
                JSONObject result = get(address,cookie);
                if (endpoint.equals("Me") && result.has("Me")) {
                    String common = CookieManager.getInstance().getCookie("https://synergia.librus.pl/gateway/api/2.0/");
                    Session.save(ctx,epoch,common);
                }
                return result;
            } catch (IOException e) {
                if (!"LOGIN".equals(e.getMessage()) || saved == null || saved.equals(cookie)) throw e;
            }
        }
        if (saved == null) throw new IOException("LOGIN");
        return get(address,saved);
    }

    private static JSONObject inbox(String endpoint) throws Exception {
        String[] parts = endpoint.split("/");
        String address = "https://wiadomosci.librus.pl/api/inbox/messages" +
            (parts[1].equals("page") ? "?page="+parts[2]+"&limit=30" : "/"+parts[2]);
        CookieManager jar = CookieManager.getInstance();
        String cookie = jar.getCookie(address);
        if (cookie != null) {
            try { return get(address,cookie); }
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
                for (java.util.Map.Entry<String,java.util.List<String>> h : con.getHeaderFields().entrySet()) {
                    if ("Set-Cookie".equalsIgnoreCase(h.getKey()))
                        for (String value : h.getValue()) jar.setCookie(url.toString(),value);
                }
                String next = con.getHeaderField("Location");
                if (status < 300 || status >= 400 || next == null) break;
                url = new URL(url,next);
            } finally { con.disconnect(); }
        }
        cookie = jar.getCookie(address);
        if (cookie == null) throw new IOException("Skrzynka niedostępna.");
        return get(address,cookie);
    }

    private static JSONObject get(String address,String cookie) throws Exception {
        HttpsURLConnection con = (HttpsURLConnection)new URL(address).openConnection();
        try {
            con.setInstanceFollowRedirects(false);
            con.setConnectTimeout(12000);
            con.setReadTimeout(15000);
            con.setRequestProperty("Cookie",cookie);
            con.setRequestProperty("Accept","application/json");
            int status = con.getResponseCode();
            if ((status >= 300 && status < 400) || status == 401 || status == 403)
                throw new IOException("LOGIN");
            if (status != 200) throw new IOException("Błąd połączenia z LIBRUS (" + status + ").");
            if (con.getContentType() == null || !con.getContentType().contains("json"))
                throw new IOException("LOGIN");
            try (BufferedReader r = new BufferedReader(new InputStreamReader(con.getInputStream(),StandardCharsets.UTF_8))) {
                StringBuilder body = new StringBuilder();
                String line;
                while ((line = r.readLine()) != null) body.append(line);
                return new JSONObject(body.toString());
            }
        } finally { con.disconnect(); }
    }
}
