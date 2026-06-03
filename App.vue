<template>
  <!-- 空模板，无界面元素 -->
</template>

<script setup>
import { onLaunch } from '@dcloudio/uni-app'
import { initializeAlarmRuntime } from './pages/index/composables/alarmRuntime.js'

onLaunch(() => {
  initializeAlarmRuntime()
})
</script>

<style>
/* 留空，全局样式可在此添加 */
</style>
