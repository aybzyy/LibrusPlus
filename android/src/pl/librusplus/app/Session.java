package pl.librusplus.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

final class Session {
    private static final String ALIAS = "LibrusPlus.session.v1";
    private static int generation;
    static synchronized int generation() { return generation; }
    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("private_session",Context.MODE_PRIVATE);
    }
    private static SecretKey key(boolean create) throws Exception {
        KeyStore keys = KeyStore.getInstance("AndroidKeyStore");
        keys.load(null);
        SecretKey existing = (SecretKey)keys.getKey(ALIAS,null);
        if (existing != null || !create) return existing;
        KeyGenerator g = KeyGenerator.getInstance("AES","AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return g.generateKey();
    }
    static synchronized String load(Context c) {
        SharedPreferences p = prefs(c);
        if (!p.contains("value")) return null;
        try {
            if (System.currentTimeMillis() > p.getLong("until",0)) { clear(c); return null; }
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            SecretKey storedKey = key(false);
            if (storedKey == null) { clear(c); return null; }
            cipher.init(Cipher.DECRYPT_MODE,storedKey,new GCMParameterSpec(128,Base64.decode(p.getString("iv",""),Base64.NO_WRAP)));
            return new String(cipher.doFinal(Base64.decode(p.getString("value",""),Base64.NO_WRAP)),StandardCharsets.UTF_8);
        } catch (javax.crypto.AEADBadTagException | android.security.keystore.KeyPermanentlyInvalidatedException | IllegalArgumentException e) {
            clear(c);
            return null;
        } catch (Exception e) {
            throw new IllegalStateException("Zapisana sesja jest chwilowo niedostępna.",e);
        }
    }
    static synchronized void save(Context c,int epoch,String cookie) throws Exception {
        if (epoch != generation || cookie == null || cookie.equals(load(c))) return;
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE,key(true));
        prefs(c).edit().putString("iv",Base64.encodeToString(cipher.getIV(),Base64.NO_WRAP))
            .putString("value",Base64.encodeToString(cipher.doFinal(cookie.getBytes(StandardCharsets.UTF_8)),Base64.NO_WRAP))
            .putLong("until",System.currentTimeMillis()+30L*86400000).commit();
    }
    static synchronized void forgetBackup(Context c,int epoch) {
        if (epoch == generation) prefs(c).edit().clear().commit();
    }
    static synchronized void clear(Context c) {
        generation++;
        prefs(c).edit().clear().commit();
        try {
            KeyStore keys = KeyStore.getInstance("AndroidKeyStore");
            keys.load(null);
            keys.deleteEntry(ALIAS);
        } catch (Exception ignored) {}
    }
}
