<template>
  <view :class="['container', darkMode ? 'dark' : 'light']">
    <view class="top-bar">
      <view class="lang-switch">
        <button
          v-for="item in langs"
          :key="item.key"
          class="lang-btn"
          :class="{ active: lang === item.key }"
          hover-class="btn-press"
          @click="setLang(item.key)"
        >
          {{ item.label }}
        </button>
      </view>
      <view class="mode-switch" @click="toggleDarkMode">
        <!-- <text class="mode-icon">{{ darkMode ? 'SUN' : 'MOON' }}</text> -->
        <text class="mode-text">{{ darkMode ? t('dayMode') : t('nightMode') }}</text>
      </view>
    </view>

    <view class="clock-card" @click="toggleClock">
      <view class="clock-container">
        <view class="clock-layer" :class="isAnalog ? 'clock-visible' : 'clock-hidden'">
          <canvas canvas-id="analogClock" class="analog-canvas"></canvas>
        </view>
        <view class="clock-layer digital-clock" :class="!isAnalog ? 'clock-visible' : 'clock-hidden'">
          <text class="time-text">{{ currentTime }}</text>
        </view>
      </view>
      <text class="date-text">{{ currentDate }}</text>
      <text class="switch-hint">{{ isAnalog ? t('switchHintAnalog') : t('switchHintDigital') }}</text>
    </view>

    <view class="alarm-display">
      <text class="alarm-label">{{ t('alarmLabel') }}</text>
      <text class="alarm-value">{{ alarmTime }}</text>
      <text class="duration-label">{{ t('durationLabel') }}: {{ alarmDuration }}{{ t('durationUnit') }}</text>
      <view class="countdown-box">
        <text class="countdown-text">{{ countdown }}</text>
      </view>
      <view class="music-status" v-if="audioName">
        <text class="music-text">{{ t('selectedMusic') }}: {{ audioName }}</text>
      </view>
    </view>

    <view class="btn-grid">
      <button class="btn btn-outline" hover-class="btn-press" @click="openTimePicker">
        {{ t('setTime') }}
      </button>
      <button class="btn btn-outline" hover-class="btn-press" @click="openDurationPicker">
        {{ t('setDuration') }}
      </button>
      <button class="btn btn-outline" hover-class="btn-press" @click="selectMusic(t)">
        {{ t('selectMusic') }}
      </button>
      <button
        class="btn btn-outline"
        hover-class="btn-press"
        @click="previewMusic"
        :disabled="!audioPath"
      >
        {{ isPreviewing ? t('stopPreview') : t('previewMusic') }}
      </button>
    </view>

    <view class="alarm-toggle-wrapper" @click="handleToggleAlarm">
      <view
        :class="['alarm-toggle-btn', alarmActive ? 'cancel-state' : 'start-state']"
        hover-class="btn-press"
      >
        <text class="toggle-btn-text">
          {{ alarmActive ? t('cancelAlarm') : t('startAlarm') }}
        </text>
      </view>
    </view>

    <view v-if="modalVisible" class="modal-mask" @click="modalVisible = false">
      <view class="modal-dialog" @click.stop>
        <text class="modal-title">{{ modalTitle }}</text>
        <text class="modal-message">{{ modalMessage }}</text>
        <button class="modal-btn" hover-class="btn-press" @click="modalVisible = false">
          {{ t('ok') }}
        </button>
      </view>
    </view>

    <view v-if="showTimePicker" class="modal-mask" @click="showTimePicker = false">
      <view class="modal-content" @click.stop>
        <text class="modal-title">{{ t('selectTime') }}</text>
        <picker-view
          class="picker-view"
          :value="pickerValue"
          @change="onPickerChange"
          indicator-style="height: 50px;"
          mask-style="background: transparent;"
        >
          <picker-view-column>
            <view v-for="(item, idx) in hourRange" :key="'h' + idx" class="picker-item">
              {{ item }}
            </view>
          </picker-view-column>
          <picker-view-column>
            <view v-for="(item, idx) in minRange" :key="'m' + idx" class="picker-item">
              {{ item }}
            </view>
          </picker-view-column>
          <picker-view-column>
            <view v-for="(item, idx) in secRange" :key="'s' + idx" class="picker-item">
              {{ item }}
            </view>
          </picker-view-column>
        </picker-view>
        <view class="modal-btns">
          <button
            class="btn-sm btn-cancel"
            hover-class="btn-press"
            @click="showTimePicker = false"
          >
            {{ t('cancel') }}
          </button>
          <button class="btn-sm btn-confirm" hover-class="btn-press" @click="confirmTime">
            {{ t('confirm') }}
          </button>
        </view>
      </view>
    </view>

    <view v-if="showDurationModal" class="modal-mask" @click="showDurationModal = false">
      <view class="modal-content duration-modal" @click.stop>
        <text class="modal-title">{{ t('selectDuration') }}</text>
        <view class="duration-options">
          <button class="duration-option" hover-class="btn-press" @click="selectDuration(5)">
            {{ t('duration5') }}
          </button>
          <button class="duration-option" hover-class="btn-press" @click="selectDuration(10)">
            {{ t('duration10') }}
          </button>
          <button class="duration-option" hover-class="btn-press" @click="selectDuration(30)">
            {{ t('duration30') }}
          </button>
          <button class="duration-option" hover-class="btn-press" @click="selectDuration(60)">
            {{ t('duration60') }}
          </button>
          <button class="duration-option custom-option" hover-class="btn-press" @click="openCustomInput">
            {{ t('durationCustom') }}
          </button>
        </view>
        <button
          class="btn-sm btn-cancel mt-30"
          hover-class="btn-press"
          @click="showDurationModal = false"
        >
          {{ t('cancel') }}
        </button>
      </view>
    </view>

    <view v-if="showCustomInput" class="modal-mask" @click="showCustomInput = false">
      <view class="modal-content custom-modal" @click.stop>
        <text class="modal-title">{{ t('durationCustom') }}</text>
        <input
          class="duration-input"
          v-model="customDuration"
          type="number"
          :placeholder="t('inputPlaceholder')"
          maxlength="3"
        />
        <view class="modal-btns">
          <button
            class="btn-sm btn-cancel"
            hover-class="btn-press"
            @click="showCustomInput = false"
          >
            {{ t('cancel') }}
          </button>
          <button class="btn-sm btn-confirm" hover-class="btn-press" @click="confirmCustomDuration(t)">
            {{ t('confirm') }}
          </button>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { langs, createTranslator } from './i18n.js'
import { useClock } from './composables/useClock.js'
import { useAlarm } from './composables/useAlarm.js'
import { useAudio } from './composables/useAudio.js'
import { getAlarmRuntimeEventName, getAlarmRuntimeStorageKey } from './composables/alarmRuntime.js'

const lang = ref('zh')
const t = createTranslator(lang)
const RUNTIME_ALARM_EVENT = getAlarmRuntimeEventName()
const RUNTIME_ALARM_STORAGE_KEY = getAlarmRuntimeStorageKey()

function setLang(l) {
  lang.value = l
}

const { darkMode, isAnalog, currentTime, currentDate, updateClock, toggleClock, toggleDarkMode } = useClock()

const {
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
} = useAlarm()

const {
  audioPath,
  audioName,
  isPreviewing,
  selectMusic,
  playAudio,
  stopAudio,
  previewMusic,
  initH5Audio,
  destroyAudio
} = useAudio(showModal)

let alarmRingingStopTimer = null

function handleToggleAlarm() {
  if (alarmActive.value) {
    clearAlarmRingingStopTimer()
  }

  toggleAlarm(
    !!audioPath.value,
    t,
    audioPath.value,
    () => {
      startCountdownTimer(() => {
        stopAudio()
      })
    },
    () => {},
    () => {
      playAudio(true)
    },
    () => {
      stopAudio()
    }
  )
}

function clearAlarmRingingStopTimer() {
  if (alarmRingingStopTimer) {
    clearTimeout(alarmRingingStopTimer)
    alarmRingingStopTimer = null
  }
}

function handleRuntimeAlarm(payload) {
  try {
    if (payload?.musicPath && payload.musicPath !== audioPath.value) {
      audioPath.value = payload.musicPath
      audioName.value = payload.musicPath.split('/').pop() || payload.musicPath
    }

    if (payload?.durationMinutes) {
      alarmDuration.value = payload.durationMinutes
    }

    clearCountdownTimer()
    clearAlarmRingingStopTimer()
    alarmActive.value = true
    countdown.value = '00:00:00'
    playAudio(true)

    alarmRingingStopTimer = setTimeout(() => {
      stopAudio()
      clearAlarmRingingStopTimer()
    }, Math.max(1, Number(payload?.durationMinutes) || alarmDuration.value) * 60 * 1000)

    uni.removeStorageSync(RUNTIME_ALARM_STORAGE_KEY)
  } catch (e) {
    console.warn('[alarm] failed to handle runtime alarm', e)
  }
}

let clockTimer = null

onMounted(() => {
  updateClock()
  clockTimer = setInterval(updateClock, 1000)
  initH5Audio()
  uni.$on(RUNTIME_ALARM_EVENT, handleRuntimeAlarm)

  try {
    const raw = uni.getStorageSync(RUNTIME_ALARM_STORAGE_KEY)
    if (raw) {
      const payload = typeof raw === 'string' ? JSON.parse(raw) : raw
      if (payload) {
        handleRuntimeAlarm(payload)
      }
    }
  } catch (e) {
    console.warn('[alarm] failed to restore runtime alarm event', e)
  }
})

onUnmounted(() => {
  clearInterval(clockTimer)
  uni.$off(RUNTIME_ALARM_EVENT, handleRuntimeAlarm)
  clearAlarmRingingStopTimer()
  clearCountdownTimer()
  destroyAudio()
})
</script>

<style>
@import './index.css';
</style>
