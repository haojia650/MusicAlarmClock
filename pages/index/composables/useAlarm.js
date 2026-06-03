import { ref } from 'vue'
import { REPEAT, MID_REPEAT, BOUNDARY_OFFSET } from '../constants.js'
import {
    isAndroidAlarmRuntimeSupported,
    openExactAlarmSettings,
    scheduleRuntimeAlarm,
    cancelRuntimeAlarm
} from './alarmRuntime.js'

const STORAGE_KEY_TIME = 'alarm_time'
const STORAGE_KEY_DURATION = 'alarm_duration'
const STORAGE_KEY_ACTIVE = 'alarm_active'

export function useAlarm() {
    const alarmTime = ref('07:00:00')
    const countdown = ref('--:--:--')
    const showTimePicker = ref(false)
    const hourRange = ref([])
    const minRange = ref([])
    const secRange = ref([])
    const pickerValue = ref([0, 0, 0])
    const modalVisible = ref(false)
    const modalTitle = ref('')
    const modalMessage = ref('')
    const alarmActive = ref(false)

    const alarmDuration = ref(5)
    const showDurationModal = ref(false)
    const showCustomInput = ref(false)
    const customDuration = ref('')

    let countdownTimer = null
    let durationTimer = null
    let alarmTriggered = false
    let scheduledOccurrence = null
    let frontendPlayCallback = null
    let nativeAlarmEnabled = false

    function restoreAlarmSettings() {
        try {
            const savedTime = uni.getStorageSync(STORAGE_KEY_TIME)
            const savedDuration = uni.getStorageSync(STORAGE_KEY_DURATION)
            const savedActive = uni.getStorageSync(STORAGE_KEY_ACTIVE)

            if (savedTime) {
                alarmTime.value = savedTime
            }
            if (savedDuration) {
                alarmDuration.value = parseInt(savedDuration, 10) || 5
            }
            if (savedActive !== '' && savedActive !== null && savedActive !== undefined) {
                alarmActive.value = savedActive === true || savedActive === 'true'
            }
        } catch (e) {
            console.warn('[alarm] failed to restore settings', e)
        }
    }

    function saveAlarmSettings() {
        try {
            uni.setStorageSync(STORAGE_KEY_TIME, alarmTime.value)
            uni.setStorageSync(STORAGE_KEY_DURATION, String(alarmDuration.value))
            uni.setStorageSync(STORAGE_KEY_ACTIVE, String(alarmActive.value))
        } catch (e) {
            console.warn('[alarm] failed to save settings', e)
        }
    }

    function initPickerData() {
        const hours = []
        const mins = []
        const secs = []

        for (let i = 0; i < 24; i++) {
            hours.push(i.toString().padStart(2, '0'))
        }
        for (let i = 0; i < 60; i++) {
            mins.push(i.toString().padStart(2, '0'))
            secs.push(i.toString().padStart(2, '0'))
        }

        for (let i = 0; i < REPEAT; i++) {
            hourRange.value.push(...hours)
            minRange.value.push(...mins)
            secRange.value.push(...secs)
        }
    }

    function setPickerToAlarmTime() {
        const [h, m, s] = alarmTime.value.split(':').map(Number)
        pickerValue.value = [MID_REPEAT * 24 + h, MID_REPEAT * 60 + m, MID_REPEAT * 60 + s]
    }

    function openTimePicker() {
        setPickerToAlarmTime()
        showTimePicker.value = true
    }

    function openDurationPicker() {
        showDurationModal.value = true
    }

    function selectDuration(minutes) {
        alarmDuration.value = minutes
        showDurationModal.value = false
        saveAlarmSettings()
    }

    function openCustomInput() {
        customDuration.value = ''
        showCustomInput.value = true
    }

    function confirmCustomDuration(t) {
        const num = parseInt(customDuration.value, 10)
        if (isNaN(num) || num < 1 || num > 120) {
            showModal(t('alarmFailTitle'), t('inputError'))
            return
        }

        alarmDuration.value = num
        showCustomInput.value = false
        showDurationModal.value = false
        saveAlarmSettings()
    }

    function onPickerChange(e) {
        let [hi, mi, si] = e.detail.value
        const hBase = 24
        const mBase = 60
        const sBase = 60
        const hTotal = REPEAT * hBase
        const mTotal = REPEAT * mBase
        const sTotal = REPEAT * sBase
        const hThresh = BOUNDARY_OFFSET * hBase
        const mThresh = BOUNDARY_OFFSET * mBase
        const sThresh = BOUNDARY_OFFSET * sBase

        if (hi < hThresh) {
            hi += MID_REPEAT * hBase
        } else if (hi >= hTotal - hThresh) {
            hi -= MID_REPEAT * hBase
        }

        if (mi < mThresh) {
            mi += MID_REPEAT * mBase
        } else if (mi >= mTotal - mThresh) {
            mi -= MID_REPEAT * mBase
        }

        if (si < sThresh) {
            si += MID_REPEAT * sBase
        } else if (si >= sTotal - sThresh) {
            si -= MID_REPEAT * sBase
        }

        pickerValue.value = [hi, mi, si]
    }

    function confirmTime() {
        const [hi, mi, si] = pickerValue.value
        const realHour = hi % 24
        const realMin = mi % 60
        const realSec = si % 60

        alarmTime.value = `${String(realHour).padStart(2, '0')}:${String(realMin).padStart(2, '0')}:${String(realSec).padStart(2, '0')}`
        showTimePicker.value = false
        alarmTriggered = false
        scheduledOccurrence = null
        saveAlarmSettings()
    }

    function showModal(title, message) {
        modalTitle.value = title
        modalMessage.value = message
        modalVisible.value = true
    }

    function stopDurationTimer() {
        if (durationTimer) {
            clearTimeout(durationTimer)
            durationTimer = null
        }
    }

    function startKeepAlive() {
        // #ifdef APP-PLUS-ANDROID
        try {
            if (plus.runtime && plus.runtime.keepAlive) {
                plus.runtime.keepAlive()
            }
        } catch (e) {
            console.warn('[alarm] keepAlive unavailable', e)
        }
        // #endif
    }

    function stopKeepAlive() {
        // #ifdef APP-PLUS-ANDROID
        try {
            if (plus.runtime && plus.runtime.cancelKeepAlive) {
                plus.runtime.cancelKeepAlive()
            }
        } catch (e) {
            console.warn('[alarm] cancelKeepAlive unavailable', e)
        }
        // #endif
    }

    function activateAlarm(onStart, onPlayMusic, useNativeAlarm = false) {
        nativeAlarmEnabled = useNativeAlarm
        alarmActive.value = true
        alarmTriggered = false
        scheduledOccurrence = null
        saveAlarmSettings()
        startKeepAlive()
        onStart && onStart()
        frontendPlayCallback = onPlayMusic
    }

    function triggerAlarm(onFrontendPlay, onDurationEnd) {
        if (alarmTriggered) {
            return
        }

        alarmTriggered = true
        countdown.value = '00:00:00'

        if (nativeAlarmEnabled) {
            return
        }

        if (onFrontendPlay) {
            setTimeout(() => {
                if (!alarmTriggered) {
                    return
                }
                onFrontendPlay()
            }, 500)
        }

        durationTimer = setTimeout(() => {
            onDurationEnd && onDurationEnd()
        }, alarmDuration.value * 60 * 1000)
    }

    function toggleAlarm(hasAudio, t, musicPath, onStart, onStop, onPlayMusic, onStopMusic) {
        if (alarmActive.value) {
            stopDurationTimer()
            alarmActive.value = false
            alarmTriggered = false
            nativeAlarmEnabled = false
            scheduledOccurrence = null
            countdown.value = '--:--:--'
            clearInterval(countdownTimer)
            stopKeepAlive()
            cancelRuntimeAlarm()
            saveAlarmSettings()

            onStopMusic && onStopMusic()
            onStop && onStop()
            return
        }

        if (!hasAudio) {
            showModal(t('alarmFailTitle'), t('noMusicSelected'))
            return
        }

        const startFrontendFallback = () => {
            activateAlarm(onStart, onPlayMusic, false)
        }

        if (isAndroidAlarmRuntimeSupported()) {
            const runtimeResult = scheduleRuntimeAlarm(alarmTime.value, musicPath, alarmDuration.value)
            if (runtimeResult.code === 0) {
                activateAlarm(onStart, onPlayMusic, true)
                return
            }

            if (runtimeResult.code === 2) {
                openExactAlarmSettings()
                showModal(t('alarmFailTitle'), 'Android 未授予精确闹钟权限，请在系统设置中打开“精确闹钟”或“闹钟和提醒”后重试。')
                return
            }

            console.warn('[alarm] runtime scheduling failed, fallback to frontend alarm', runtimeResult)
            startFrontendFallback()
            return
        }

        startFrontendFallback()
    }

    function updateCountdown(onDurationEnd) {
        if (!alarmActive.value) {
            countdown.value = '--:--:--'
            return
        }

        const [h, m, s] = alarmTime.value.split(':').map(Number)
        const now = new Date()
        const trigger = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, s)
        if (trigger.getTime() <= now.getTime()) {
            trigger.setDate(trigger.getDate() + 1)
        }

        const occurrence = trigger.getTime()
        if (scheduledOccurrence !== occurrence) {
            scheduledOccurrence = occurrence
            alarmTriggered = false
        }

        const diffMs = occurrence - now.getTime()
        if (diffMs <= 1000 && !alarmTriggered) {
            triggerAlarm(() => {
                if (frontendPlayCallback) {
                    frontendPlayCallback()
                }
            }, () => onDurationEnd && onDurationEnd())
            return
        }

        const totalSeconds = Math.max(0, Math.floor(diffMs / 1000))
        const hours = Math.floor(totalSeconds / 3600)
        const minutes = Math.floor((totalSeconds % 3600) / 60)
        const seconds = totalSeconds % 60
        countdown.value = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    }

    function startCountdownTimer(onDurationEnd) {
        clearInterval(countdownTimer)
        updateCountdown(onDurationEnd)
        countdownTimer = setInterval(() => updateCountdown(onDurationEnd), 1000)
    }

    function clearCountdownTimer() {
        clearInterval(countdownTimer)
        stopDurationTimer()
    }

    restoreAlarmSettings()
    initPickerData()
    setPickerToAlarmTime()

    return {
        alarmTime,
        countdown,
        showTimePicker,
        hourRange,
        minRange,
        secRange,
        pickerValue,
        modalVisible,
        modalTitle,
        modalMessage,
        alarmActive,
        openTimePicker,
        onPickerChange,
        confirmTime,
        showModal,
        toggleAlarm,
        startCountdownTimer,
        clearCountdownTimer,
        alarmDuration,
        showDurationModal,
        showCustomInput,
        customDuration,
        openDurationPicker,
        selectDuration,
        openCustomInput,
        confirmCustomDuration
    }
}
