<template>
  <div class="cloud-music-view">
    <CloudMusicPanel />
  </div>
</template>

<script setup>
import CloudMusicPanel from './CloudMusicPanel.vue'
</script>

<style scoped>
.cloud-music-view {
  height: 100%;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}
</style>
