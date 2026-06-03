package com.shione.alarm;

import android.app.AlarmManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;

import io.dcloud.feature.uniapp.annotation.UniJSMethod;
import io.dcloud.feature.uniapp.bridge.UniJSCallback;
import io.dcloud.feature.uniapp.common.UniModule;

public class AlarmPlugin extends UniModule {

    @UniJSMethod
    public void setAlarm(String time, String musicPath, int durationMinutes, UniJSCallback callback) {
        try {
            Context context = mUniSDKInstance.getContext();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
                if (!alarmManager.canScheduleExactAlarms()) {
                    callback.invoke(createResult(2, "未授予精确闹钟权限"));
                    return;
                }
            }

            String[] parts = time.split(":");
            int hour = Integer.parseInt(parts[0]);
            int minute = Integer.parseInt(parts[1]);
            int second = Integer.parseInt(parts[2]);

            saveAlarmConfig(context, musicPath, durationMinutes);
            AlarmScheduler.scheduleAlarm(context, hour, minute, second);
            callback.invoke(createResult(0, "闹钟设置成功"));
        } catch (Exception e) {
            callback.invoke(createResult(-1, "设置失败: " + e.getMessage()));
        }
    }

    @UniJSMethod
    public void cancelAlarm(UniJSCallback callback) {
        try {
            Context context = mUniSDKInstance.getContext();
            AlarmScheduler.cancelAlarm(context);
            callback.invoke(createResult(0, "闹钟已取消"));
        } catch (Exception e) {
            callback.invoke(createResult(-1, "取消失败: " + e.getMessage()));
        }
    }

    @UniJSMethod
    public void stopRinging(UniJSCallback callback) {
        try {
            Context context = mUniSDKInstance.getContext();
            AlarmService.stop(context);
            callback.invoke(createResult(0, "响铃已停止"));
        } catch (Exception e) {
            callback.invoke(createResult(-1, "停止失败: " + e.getMessage()));
        }
    }

    private void saveAlarmConfig(Context context, String path, int durationMinutes) {
        SharedPreferences prefs = context.getSharedPreferences(AlarmScheduler.PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
                .putString(AlarmScheduler.KEY_MUSIC_PATH, path)
                .putInt(AlarmScheduler.KEY_DURATION_MINUTES, Math.max(1, durationMinutes))
                .apply();
    }

    private String createResult(int code, String msg) {
        return "{\"code\":" + code + ",\"msg\":\"" + msg + "\"}";
    }
}
