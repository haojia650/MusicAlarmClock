package com.shione.alarm;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import java.util.Calendar;

public final class AlarmScheduler {
    public static final String ACTION_ALARM = "com.shione.alarm.ALARM_TRIGGER";
    public static final String PREFS_NAME = "alarm_prefs";
    public static final String KEY_ACTIVE = "active";
    public static final String KEY_HOUR = "hour";
    public static final String KEY_MINUTE = "minute";
    public static final String KEY_SECOND = "second";
    public static final String KEY_DURATION_MINUTES = "duration_minutes";
    public static final String KEY_TRIGGER_AT = "trigger_at";
    public static final String KEY_MUSIC_PATH = "music_path";
    public static final int REQUEST_CODE = 1001;

    private AlarmScheduler() {
    }

    public static void scheduleAlarm(Context context, int hour, int minute, int second) {
        long triggerAt = computeNextTriggerAt(hour, minute, second);
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
                .putBoolean(KEY_ACTIVE, true)
                .putInt(KEY_HOUR, hour)
                .putInt(KEY_MINUTE, minute)
                .putInt(KEY_SECOND, second)
                .putLong(KEY_TRIGGER_AT, triggerAt)
                .apply();

        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pendingIntent = createPendingIntent(context, hour, minute, second);
        PendingIntent showIntent = createShowIntent(context);

        if (showIntent != null) {
            AlarmManager.AlarmClockInfo alarmClockInfo = new AlarmManager.AlarmClockInfo(triggerAt, showIntent);
            alarmManager.setAlarmClock(alarmClockInfo, pendingIntent);
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent);
        } else {
            alarmManager.setExact(AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent);
        }
    }

    public static void cancelAlarm(Context context) {
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        alarmManager.cancel(createPendingIntent(context, 0, 0, 0));

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
                .putBoolean(KEY_ACTIVE, false)
                .remove(KEY_TRIGGER_AT)
                .apply();

        AlarmService.stop(context);
    }

    public static void rescheduleIfNeeded(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (!prefs.getBoolean(KEY_ACTIVE, false)) {
            return;
        }

        int hour = prefs.getInt(KEY_HOUR, -1);
        int minute = prefs.getInt(KEY_MINUTE, -1);
        int second = prefs.getInt(KEY_SECOND, -1);
        if (hour < 0 || minute < 0 || second < 0) {
            return;
        }

        scheduleAlarm(context, hour, minute, second);
    }

    private static PendingIntent createPendingIntent(Context context, int hour, int minute, int second) {
        Intent intent = new Intent(context, AlarmReceiver.class);
        intent.setAction(ACTION_ALARM);
        intent.putExtra(KEY_HOUR, hour);
        intent.putExtra(KEY_MINUTE, minute);
        intent.putExtra(KEY_SECOND, second);
        return PendingIntent.getBroadcast(
                context,
                REQUEST_CODE,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static PendingIntent createShowIntent(Context context) {
        Intent launchIntent = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (launchIntent == null) {
            return null;
        }

        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(
                context,
                REQUEST_CODE + 1,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static long computeNextTriggerAt(int hour, int minute, int second) {
        Calendar calendar = Calendar.getInstance();
        calendar.set(Calendar.HOUR_OF_DAY, hour);
        calendar.set(Calendar.MINUTE, minute);
        calendar.set(Calendar.SECOND, second);
        calendar.set(Calendar.MILLISECOND, 0);
        if (calendar.getTimeInMillis() <= System.currentTimeMillis()) {
            calendar.add(Calendar.DAY_OF_MONTH, 1);
        }
        return calendar.getTimeInMillis();
    }
}
