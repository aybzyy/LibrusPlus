package pl.librusplus.app;

import android.webkit.CookieManager;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import javax.net.ssl.HttpsURLConnection;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

final class DiaryApi {
    static JSONObject read(String endpoint) throws Exception {
        if (!Arrays.asList("Me","Grades","Subjects","Lessons","Grades/Categories","SchoolNotices").contains(endpoint))
            throw new IOException("Nieznany zasób.");
        String address = "https://synergia.librus.pl/gateway/api/2.0/" + endpoint;
        String cookie = CookieManager.getInstance().getCookie(address);
        if (cookie == null) throw new IOException("LOGIN");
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
