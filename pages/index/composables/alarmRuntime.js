const ACTION_RUNTIME_ALARM = 'com.music.alarm.RUNTIME_ALARM'
const STORAGE_KEY_RUNTIME_EVENT = 'alarm_runtime_event'
const EVENT_RUNTIME_ALARM = 'alarm-runtime-trigger'
const REQUEST_CODE_RUNTIME_ALARM = 2201

let runtimeReceiverRegistered = false
let runtimeReceiver = null

export function getAlarmRuntimeEventName() {
    return EVENT_RUNTIME_ALARM
}

export function getAlarmRuntimeStorageKey() {
    return STORAGE_KEY_RUNTIME_EVENT
}

export function isAndroidAlarmRuntimeSupported() {
    // #ifdef APP-PLUS-ANDROID
    return typeof plus !== 'undefined' && !!plus.android
    // #endif

    // #ifndef APP-PLUS-ANDROID
    return false
    // #endif
}

function computeNextTriggerAt(time) {
    const [hour, minute, second] = time.split(':').map(Number)
    const now = new Date()
    const trigger = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, second, 0)
    if (trigger.getTime() <= now.getTime()) {
        trigger.setDate(trigger.getDate() + 1)
    }
    return trigger.getTime()
}

function persistRuntimeEvent(payload) {
    try {
        uni.setStorageSync(STORAGE_KEY_RUNTIME_EVENT, JSON.stringify({
            ...payload,
            receivedAt: Date.now()
        }))
    } catch (e) {
        console.warn('[alarm-runtime] failed to persist runtime event', e)
    }
}

export function openExactAlarmSettings() {
    // #ifdef APP-PLUS-ANDROID
    try {
        const main = plus.android.runtimeMainActivity()
        const Intent = plus.android.importClass('android.content.Intent')
        const Uri = plus.android.importClass('android.net.Uri')
        const Settings = plus.android.importClass('android.provider.Settings')

        const intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM)
        intent.setData(Uri.parse(`package:${main.getPackageName()}`))
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        main.startActivity(intent)
    } catch (e) {
        console.warn('[alarm-runtime] failed to open exact alarm settings', e)
    }
    // #endif
}

export function initializeAlarmRuntime() {
    if (!isAndroidAlarmRuntimeSupported() || runtimeReceiverRegistered) {
        return
    }

    // #ifdef APP-PLUS-ANDROID
    try {
        const main = plus.android.runtimeMainActivity()
        const appContext = main.getApplicationContext()
        const IntentFilter = plus.android.importClass('android.content.IntentFilter')

        runtimeReceiver = plus.android.implements('io.dcloud.feature.internal.sdk.SDKReceiver', {
            onReceive(context, intent) {
                try {
                    const action = intent.getAction()
                    if (action !== ACTION_RUNTIME_ALARM) {
                        return
                    }

                    const payload = {
                        musicPath: intent.getStringExtra('music_path') || '',
                        durationMinutes: intent.getIntExtra('duration_minutes', 5),
                        triggerAt: Number(intent.getLongExtra('trigger_at', 0))
                    }

                    persistRuntimeEvent(payload)
                    try {
                        uni.$emit(EVENT_RUNTIME_ALARM, payload)
                    } catch (emitError) {
                        console.warn('[alarm-runtime] failed to emit runtime event', emitError)
                    }
                } catch (e) {
                    console.warn('[alarm-runtime] receiver onReceive failed', e)
                }
            }
        })

        const filter = new IntentFilter()
        filter.addAction(ACTION_RUNTIME_ALARM)
        appContext.registerReceiver(runtimeReceiver, filter)
        runtimeReceiverRegistered = true
    } catch (e) {
        console.warn('[alarm-runtime] failed to register runtime receiver', e)
    }
    // #endif
}

function createAlarmIntent(main, triggerAt, musicPath, durationMinutes) {
    const Intent = plus.android.importClass('android.content.Intent')
    const intent = new Intent(ACTION_RUNTIME_ALARM)
    intent.setPackage(main.getPackageName())
    intent.putExtra('music_path', musicPath || '')
    intent.putExtra('duration_minutes', Math.max(1, Number(durationMinutes) || 5))
    intent.putExtra('trigger_at', Number(triggerAt))
    return intent
}

export function scheduleRuntimeAlarm(time, musicPath, durationMinutes) {
    if (!isAndroidAlarmRuntimeSupported()) {
        return { code: 1, msg: 'runtime alarm unsupported on current platform' }
    }

    initializeAlarmRuntime()

    // #ifdef APP-PLUS-ANDROID
    try {
        const main = plus.android.runtimeMainActivity()
        const appContext = main.getApplicationContext()
        const Context = plus.android.importClass('android.content.Context')
        const AlarmManager = plus.android.importClass('android.app.AlarmManager')
        const PendingIntent = plus.android.importClass('android.app.PendingIntent')
        const Build = plus.android.importClass('android.os.Build')

        const triggerAt = computeNextTriggerAt(time)
        const alarmManager = appContext.getSystemService(Context.ALARM_SERVICE)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !alarmManager.canScheduleExactAlarms()) {
            return { code: 2, msg: 'missing exact alarm permission' }
        }

        const intent = createAlarmIntent(main, triggerAt, musicPath, durationMinutes)
        const flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        const pendingIntent = PendingIntent.getBroadcast(
            appContext,
            REQUEST_CODE_RUNTIME_ALARM,
            intent,
            flags
        )

        alarmManager.cancel(pendingIntent)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent)
        } else {
            alarmManager.setExact(AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent)
        }

        return { code: 0, msg: 'ok', triggerAt }
    } catch (e) {
        console.error('[alarm-runtime] failed to schedule runtime alarm', e)
        return { code: -1, msg: String(e) }
    }
    // #endif

    return { code: 1, msg: 'runtime alarm unsupported on current platform' }
}

export function cancelRuntimeAlarm() {
    if (!isAndroidAlarmRuntimeSupported()) {
        return
    }

    // #ifdef APP-PLUS-ANDROID
    try {
        const main = plus.android.runtimeMainActivity()
        const appContext = main.getApplicationContext()
        const Context = plus.android.importClass('android.content.Context')
        const PendingIntent = plus.android.importClass('android.app.PendingIntent')

        const alarmManager = appContext.getSystemService(Context.ALARM_SERVICE)
        const intent = createAlarmIntent(main, 0, '', 5)
        const flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        const pendingIntent = PendingIntent.getBroadcast(
            appContext,
            REQUEST_CODE_RUNTIME_ALARM,
            intent,
            flags
        )

        alarmManager.cancel(pendingIntent)
        pendingIntent.cancel()
    } catch (e) {
        console.warn('[alarm-runtime] failed to cancel runtime alarm', e)
    }
    // #endif
}
