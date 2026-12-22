import { computed, ref, onMounted, onUnmounted } from 'vue'

const activeDropdownId = ref(null)
let dropdownSeed = 0

export function useDropdown() {
  const dropdownId = `dropdown-${++dropdownSeed}`
  const moreBtnRef = ref(null)
  const dropdownPosition = ref({ x: 0, y: 0 })
  const isOpen = computed(() => activeDropdownId.value === dropdownId)

  const updateDropdownPosition = () => {
    const btnRef = moreBtnRef.value
    if (btnRef) {
      const rect = btnRef.getBoundingClientRect()
      const menuWidth = 160
      const menuHeight = 200

      let x = rect.right - menuWidth
      let y = rect.top - 80

      if (x < 10) x = 10
      if (x + menuWidth > window.innerWidth - 10) {
        x = window.innerWidth - menuWidth - 10
      }

      if (y < 10) y = rect.bottom + 10
      if (y + menuHeight > window.innerHeight - 10) {
        y = rect.top - menuHeight - 10
        if (y < 10) y = 10
      }

      dropdownPosition.value = { x, y }
    }
  }

  const closeDropdown = () => {
    if (activeDropdownId.value === dropdownId) {
      activeDropdownId.value = null
    }
  }

  const handleMoreClick = () => {
    if (isOpen.value) {
      closeDropdown()
    } else {
      updateDropdownPosition()
      activeDropdownId.value = dropdownId
    }
  }

  const handleClickOutside = (e) => {
    if (!isOpen.value) {
      return
    }

    if (moreBtnRef.value && !moreBtnRef.value.contains(e.target)) {
      closeDropdown()
    }
  }

  const handleScroll = () => {
    if (isOpen.value) {
      closeDropdown()
    }
  }

  const handleResize = () => {
    if (isOpen.value) {
      closeDropdown()
    }
  }

  const setMoreBtnRef = (el) => {
    moreBtnRef.value = el
  }

  onMounted(() => {
    window.addEventListener('scroll', handleScroll, true)
    window.addEventListener('resize', handleResize)
    document.addEventListener('click', handleClickOutside)
  })

  onUnmounted(() => {
    window.removeEventListener('scroll', handleScroll, true)
    window.removeEventListener('resize', handleResize)
    document.removeEventListener('click', handleClickOutside)
  })

  return {
    isOpen,
    dropdownPosition,
    updateDropdownPosition,
    closeDropdown,
    handleMoreClick,
    setMoreBtnRef,
  }
}
