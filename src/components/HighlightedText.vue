<template>
  <component :is="tag"
             class="highlighted-text">
    <template v-for="(segment, index) in segments"
              :key="`${index}-${segment.text}`">
      <span v-if="segment.highlight"
            class="search-highlight">{{ segment.text }}</span>
      <template v-else>{{ segment.text }}</template>
    </template>
  </component>
</template>

<script setup>
import { computed } from 'vue'
import { splitTextByKeyword } from '../utils/track'

const props = defineProps({
  text: {
    type: [String, Number],
    default: '',
  },
  keyword: {
    type: String,
    default: '',
  },
  tag: {
    type: String,
    default: 'span',
  },
})

const segments = computed(() =>
  splitTextByKeyword(String(props.text ?? ''), props.keyword)
)
</script>

<style scoped>
.highlighted-text {
  display: block;
  min-width: 0;
}

.search-highlight {
  color: #ff6b6b;
  font-weight: 600;
  background: #60a5fa21;
  padding: 0 2px;
  border-radius: 2px;
}
</style>
