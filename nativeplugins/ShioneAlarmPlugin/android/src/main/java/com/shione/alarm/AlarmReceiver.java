package com.shione.alarm;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        Intent serviceIntent = new Intent(context, AlarmService.class);
        serviceIntent.putExtra(AlarmScheduler.KEY_HOUR, intent.getIntExtra(AlarmScheduler.KEY_HOUR, 0));
        serviceIntent.putExtra(AlarmScheduler.KEY_MINUTE, intent.getIntExtra(AlarmScheduler.KEY_MINUTE, 0));
        serviceIntent.putExtra(AlarmScheduler.KEY_SECOND, intent.getIntExtra(AlarmScheduler.KEY_SECOND, 0));

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.startForegroundService(serviceIntent);
        } else {
            context.startService(serviceIntent);
        }

        AlarmScheduler.rescheduleIfNeeded(context);
    }
}
