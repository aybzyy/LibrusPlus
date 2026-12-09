package pl.librusplus.app;

import android.app.*;
import android.app.job.*;
import android.content.*;
import org.json.*;
import java.util.*;

public class Watch extends JobService {
    static final int JOB = 1401;
    private volatile int generation;
    @Override public boolean onStartJob(JobParameters params) {
        int run = ++generation;
        new Thread(() -> {
            boolean retry = false;
            try {
                JSONObject me = DiaryApi.read(Watch.this,"Me").getJSONObject("Me");
                String account = me.getJSONObject("Account").getString("UserId")+"-"+me.getJSONObject("User").optString("FirstName");
                JSONArray grades = DiaryApi.read(Watch.this,"Grades").getJSONArray("Grades");
                Set<String> now = new HashSet<>();
                for (int i=0;i<grades.length();i++) {
                    JSONObject g = grades.getJSONObject(i);
                    now.add(g.getString("Id")+"="+g.getString("Grade"));
                }
                new android.os.Handler(getMainLooper()).post(() -> {
                    if (generation != run || getSystemService(JobScheduler.class).getPendingJob(JOB) == null) return;
                    SharedPreferences prefs = getSharedPreferences("watch",0);
                    Set<String> old = prefs.getStringSet("seen",null);
                    if (account.equals(prefs.getString("account","")) && old != null && !old.containsAll(now)) notifyGrade();
                    prefs.edit().putString("account",account).putStringSet("seen",now).apply();
                    jobFinished(params,false);
                });
                return;
            } catch (Exception e) { retry = !java.util.Arrays.asList("LOGIN","NO_SESSION","ACCESS_DENIED").contains(e.getMessage()); }
            if (generation == run) jobFinished(params,retry);
        }).start();
        return true;
    }
    private void notifyGrade() {
        NotificationManager manager = getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel("grades","Oceny",NotificationManager.IMPORTANCE_DEFAULT));
        PendingIntent open = PendingIntent.getActivity(this,0,new Intent(this,Panel.class),PendingIntent.FLAG_IMMUTABLE);
        manager.notify(1,new Notification.Builder(this,"grades").setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("LibrusPlus").setContentText("W dzienniku pojawiły się nowe lub zmienione oceny.")
            .setContentIntent(open).setAutoCancel(true).build());
    }
    @Override public boolean onStopJob(JobParameters params) { generation++; return true; }
}
