package com.shione.alarm;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.core.app.NotificationCompat;

import java.io.File;

public class AlarmService extends Service {
    private static final String CHANNEL_ID = "alarm_channel";
    private static final int NOTIFY_ID = 1001;

    private MediaPlayer mediaPlayer;
    private PowerManager.WakeLock wakeLock;
    private Handler handler;
    private Runnable stopRunnable;

    public static void stop(Context context) {
        Intent intent = new Intent(context, AlarmService.class);
        context.stopService(intent);
    }

    @Override
    public void onCreate() {
        super.onCreate();
        handler = new Handler(Looper.getMainLooper());
        PowerManager powerManager = (PowerManager) getSystemService(Context.POWER_SERVICE);
        wakeLock = powerManager.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK,
                "MusicAlarmClock:AlarmWakeLock"
        );
        wakeLock.acquire(10 * 60 * 1000L);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        createNotificationChannel();
        startForeground(NOTIFY_ID, createNotification());
        playAlarmSound();
        scheduleAutoStop();
        return START_STICKY;
    }

    private Notification createNotification() {
        Intent launchIntent = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent contentIntent = null;
        if (launchIntent != null) {
            contentIntent = PendingIntent.getActivity(
                    this,
                    0,
                    launchIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
        }

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle("闹钟响铃中")
                .setContentText("音乐闹钟正在后台播放")
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setOngoing(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_ALARM);

        if (contentIntent != null) {
            builder.setContentIntent(contentIntent);
        }

        return builder.build();
    }

    private void playAlarmSound() {
        stopPlayer();

        SharedPreferences prefs = getSharedPreferences(AlarmScheduler.PREFS_NAME, MODE_PRIVATE);
        String musicPath = prefs.getString(AlarmScheduler.KEY_MUSIC_PATH, "");
        Uri fallbackUri = Settings.System.DEFAULT_ALARM_ALERT_URI;

        try {
            mediaPlayer = new MediaPlayer();
            mediaPlayer.setAudioAttributes(
                    new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ALARM)
                            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                            .build()
            );
            mediaPlayer.setLooping(true);

            if (!musicPath.isEmpty() && new File(musicPath).exists()) {
                mediaPlayer.setDataSource(musicPath);
            } else {
                mediaPlayer.setDataSource(this, fallbackUri);
            }

            mediaPlayer.prepare();
            mediaPlayer.start();
        } catch (Exception e) {
            stopPlayer();
            try {
                mediaPlayer = MediaPlayer.create(this, fallbackUri);
                if (mediaPlayer != null) {
                    mediaPlayer.setLooping(true);
                    mediaPlayer.start();
                }
            } catch (Exception ignored) {
            }
        }
    }

    private void scheduleAutoStop() {
        cancelAutoStop();

        SharedPreferences prefs = getSharedPreferences(AlarmScheduler.PREFS_NAME, MODE_PRIVATE);
        int durationMinutes = Math.max(1, prefs.getInt(AlarmScheduler.KEY_DURATION_MINUTES, 5));
        stopRunnable = this::stopSelf;
        handler.postDelayed(stopRunnable, durationMinutes * 60L * 1000L);
    }

    private void cancelAutoStop() {
        if (handler != null && stopRunnable != null) {
            handler.removeCallbacks(stopRunnable);
            stopRunnable = null;
        }
    }

    private void stopPlayer() {
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) {
                    mediaPlayer.stop();
                }
            } catch (IllegalStateException ignored) {
            }
            mediaPlayer.release();
            mediaPlayer = null;
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (manager.getNotificationChannel(CHANNEL_ID) == null) {
                NotificationChannel channel = new NotificationChannel(
                        CHANNEL_ID,
                        "闹钟提醒",
                        NotificationManager.IMPORTANCE_HIGH
                );
                channel.setDescription("用于后台音乐闹钟播放");
                channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                manager.createNotificationChannel(channel);
            }
        }
    }

    @Override
    public void onDestroy() {
        cancelAutoStop();
        stopPlayer();
        if (wakeLock != null && wakeLock.isHeld()) {
            wakeLock.release();
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
