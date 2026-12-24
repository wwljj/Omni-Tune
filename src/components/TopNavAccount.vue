<template>
  <div class="top-nav">
    <div v-if="!hideActions" class="user-section">
      <div
        v-if="userInfo"
        class="user-info"
        title="账号菜单"
        @click.stop="$emit('toggle-user-menu')"
      >
        <div class="avatar-wrapper">
          <img
            :src="getProxyUrl(userInfo.avatar)"
            class="user-avatar"
            alt="头像"
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
          />
          <div v-if="isSyncing" class="sync-indicator" title="正在同步...">
            <Icon icon="mdi:sync" width="12" height="12" class="syncing-icon" />
          </div>
        </div>
        <span class="user-name">{{ userInfo.username }}</span>
        <Icon icon="mdi:chevron-down" class="user-chevron" width="16" height="16" />

        <div v-if="showUserMenu" class="user-menu">
          <div class="menu-header">
            <img
              :src="getProxyUrl(userInfo.avatar)"
              class="menu-avatar"
              alt="头像"
              referrerPolicy="no-referrer"
              loading="lazy"
              decoding="async"
            />
            <div class="menu-user-info">
              <div class="menu-username">{{ userInfo.username }}</div>
              <div class="menu-level">
                <Icon icon="mdi:star" width="14" height="14" />
                Lv.{{ userInfo.level }}
                <span v-if="userInfo.isVip" class="vip-badge">VIP</span>
              </div>
            </div>
          </div>
          <div class="menu-body">
            <div class="menu-meta-grid">
              <div class="menu-meta-item">
                <span class="menu-meta-label">UID</span>
                <span class="menu-meta-value">{{ accountUserIdLabel }}</span>
              </div>
              <div class="menu-meta-item">
                <span class="menu-meta-label">同步账号</span>
                <span class="menu-meta-value">{{ accountSyncScopeLabel }}</span>
              </div>
            </div>

            <div class="menu-sync-card" :class="`is-${accountSyncStatus.tone}`">
              <div class="menu-sync-row">
                <div class="menu-sync-title">
                  <Icon :icon="accountSyncStatus.icon" width="16" height="16" />
                  <span>{{ accountSyncStatus.title }}</span>
                </div>
                <span v-if="accountSyncStatus.timeLabel" class="menu-sync-time">{{
                  accountSyncStatus.timeLabel
                }}</span>
              </div>
              <div class="menu-sync-description">{{ accountSyncStatus.description }}</div>
            </div>

            <div class="menu-stat-grid">
              <div class="menu-stat-item">
                <span class="menu-stat-value">{{ accountSyncSnapshot.playHistory }}</span>
                <span class="menu-stat-label">历史</span>
              </div>
              <div class="menu-stat-item">
                <span class="menu-stat-value">{{ accountSyncSnapshot.playlists }}</span>
                <span class="menu-stat-label">歌单</span>
              </div>
              <div class="menu-stat-item">
                <span class="menu-stat-value">{{ accountSyncSnapshot.favorites }}</span>
                <span class="menu-stat-label">最爱</span>
              </div>
              <div class="menu-stat-item">
                <span class="menu-stat-value">{{ accountSyncSnapshot.downloads }}</span>
                <span class="menu-stat-label">下载</span>
              </div>
            </div>

            <div class="menu-actions">
              <button
                class="menu-item"
                :disabled="isPageRefreshing"
                @click.stop="$emit('page-refresh')"
              >
                <Icon
                  :icon="isPageRefreshing ? 'mdi:loading' : 'mdi:refresh'"
                  width="18"
                  height="18"
                  :class="{ spinning: isPageRefreshing }"
                />
                重载页面缓存
              </button>
              <button
                class="menu-item"
                :disabled="isSyncing"
                @click.stop="$emit('user-menu-refresh')"
              >
                <Icon
                  :icon="isSyncing ? 'mdi:loading' : 'mdi:cloud-sync'"
                  width="18"
                  height="18"
                  :class="{ spinning: isSyncing }"
                />
                同步云端数据
              </button>
              <button class="menu-item" @click.stop="$emit('open-settings')">
                <Icon icon="mdi:cog" width="18" height="18" />
                账号与设置
              </button>
              <button class="menu-item danger" @click.stop="$emit('request-logout')">
                <Icon icon="mdi:logout" width="18" height="18" />
                退出登录
              </button>
            </div>

            <div class="menu-note">退出仅影响当前设备登录状态，不会删除云端数据。</div>
          </div>
        </div>
      </div>
      <button v-else class="login-link" title="登录账号" @click="$emit('open-login')">
        <Icon icon="mdi:login" width="18" height="18" />
        <span class="top-nav-label">登录</span>
      </button>
    </div>
  </div>
</template>

<script setup>
import { Icon } from '@iconify/vue/offline'
import { getProxyUrl } from '../utils/media'

defineProps({
  userInfo: { type: Object, default: null },
  isSyncing: { type: Boolean, default: false },
  isPageRefreshing: { type: Boolean, default: false },
  showUserMenu: { type: Boolean, default: false },
  accountUserIdLabel: { type: String, default: '' },
  accountSyncScopeLabel: { type: String, default: '' },
  accountSyncStatus: {
    type: Object,
    default: () => ({
      tone: 'idle',
      icon: 'mdi:cloud-check-outline',
      title: '',
      description: '',
      timeLabel: '',
    }),
  },
  accountSyncSnapshot: {
    type: Object,
    default: () => ({ playHistory: 0, playlists: 0, favorites: 0, downloads: 0 }),
  },
  hideActions: { type: Boolean, default: false },
})

defineEmits([
  'toggle-user-menu',
  'page-refresh',
  'user-menu-refresh',
  'open-settings',
  'request-logout',
  'open-login',
])
</script>

<style scoped>
.top-nav {
  display: flex;
  gap: 12px;
  justify-content: flex-end;
  align-items: center;
  z-index: 20;
}

.user-section {
  position: relative;
}

.user-info {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 500;
  transition: all 0.3s ease;
  cursor: pointer;
}

.user-avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid var(--primary);
  box-shadow: 0 0 12px rgba(14, 165, 233, 0.4);
}

.avatar-wrapper {
  position: relative;
  display: inline-block;
}

.sync-indicator {
  position: absolute;
  bottom: -2px;
  right: -2px;
  width: 16px;
  height: 16px;
  background: linear-gradient(135deg, var(--primary), #60a5fa);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid var(--dark);
  box-shadow: 0 2px 8px rgba(14, 165, 233, 0.5);
}

.syncing-icon {
  animation: spin 1s linear infinite;
  color: white;
}

.user-name {
  max-width: 100px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-menu {
  position: absolute;
  top: calc(100% + 12px);
  right: 0;
  width: 340px;
  max-width: calc(100vw - 24px);
  background: var(--panel-bg);
  backdrop-filter: blur(20px);
  border-radius: 16px;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.4);
  border: 1px solid var(--surface-3);
  overflow: hidden;
  z-index: 1000;
  animation: slideDown 0.3s ease;
}

@keyframes slideDown {
  from {
    opacity: 0;
    transform: translateY(-10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

.menu-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 18px;
  background: linear-gradient(135deg, var(--primary), #60a5fa);
}

.menu-avatar {
  width: 54px;
  height: 54px;
  border-radius: 50%;
  object-fit: cover;
  border: 3px solid white;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
}

.menu-user-info {
  flex: 1;
  min-width: 0;
}

.menu-username {
  font-size: 18px;
  font-weight: 600;
  color: white;
  margin-bottom: 8px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.menu-level {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  color: var(--text-primary);
}

.vip-badge {
  background: linear-gradient(135deg, #ffd700, #ffaa00);
  color: #000;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 10px;
  font-weight: 700;
  margin-left: 6px;
}

.menu-body {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.menu-meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.menu-meta-item {
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--surface-1);
  border: 1px solid var(--surface-2);
}

.menu-meta-label {
  display: block;
  font-size: 12px;
  color: var(--text-muted);
  margin-bottom: 6px;
}

.menu-meta-value {
  display: block;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.menu-sync-card {
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid var(--surface-3);
  background: var(--surface-1);
}

.menu-sync-card.is-active {
  border-color: rgba(14, 165, 233, 0.35);
  background: rgba(14, 165, 233, 0.08);
}

.menu-sync-card.is-success {
  border-color: rgba(16, 185, 129, 0.35);
  background: rgba(16, 185, 129, 0.08);
}

.menu-sync-card.is-danger {
  border-color: rgba(239, 68, 68, 0.35);
  background: rgba(239, 68, 68, 0.08);
}

.menu-sync-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 6px;
}

.menu-sync-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}

.menu-sync-time {
  font-size: 12px;
  color: var(--text-muted);
  white-space: nowrap;
}

.menu-sync-description {
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-secondary);
}

.menu-stat-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.menu-stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 12px 8px;
  border-radius: 12px;
  background: var(--surface-1);
  border: 1px solid var(--surface-2);
}

.menu-stat-value {
  font-size: 18px;
  font-weight: 700;
  color: var(--text-primary);
}

.menu-stat-label {
  font-size: 12px;
  color: var(--text-secondary);
}

.menu-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.menu-item {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 12px 14px;
  background: var(--surface-1);
  border: 1px solid var(--surface-2);
  border-radius: 12px;
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
}

.menu-item:hover:not(:disabled) {
  background: rgba(14, 165, 233, 0.1);
  border-color: rgba(14, 165, 233, 0.25);
  color: var(--primary);
}

.menu-item:disabled {
  opacity: 0.65;
  cursor: wait;
}

.menu-item.danger:hover {
  background: rgba(239, 68, 68, 0.12);
  border-color: rgba(239, 68, 68, 0.28);
  color: #f87171;
}

.menu-note {
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-muted);
  padding-top: 2px;
}

.login-link {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 12px 24px;
  background: var(--panel-bg-mid);
  backdrop-filter: blur(20px);
  color: var(--text-primary);
  border-radius: 28px;
  border: 1px solid var(--surface-3);
  font-size: 14px;
  font-weight: 500;
  transition: all 0.3s ease;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
  cursor: pointer;
}

.login-link:hover {
  background: linear-gradient(135deg, var(--primary), #60a5fa);
  color: white;
  box-shadow: 0 8px 24px rgba(14, 165, 233, 0.4);
  border-color: transparent;
}

@media (max-width: 768px) {
  .user-info {
    gap: 8px;
    padding: 4px 8px 4px 4px;
    border-radius: 16px;
  }

  .user-avatar {
    width: 32px;
    height: 32px;
  }

  .user-name {
    max-width: 72px;
    font-size: 13px;
  }

  .login-link {
    min-height: 36px;
    padding: 0 12px;
    border-radius: 14px;
    font-size: 13px;
    justify-content: center;
    backdrop-filter: none;
  }

  .user-menu {
    position: fixed;
    top: max(calc(var(--safe-area-top) + 20px), calc(29% - 213px));
    left: 50%;
    right: auto;
    width: min(320px, calc(100vw - 24px));
    max-height: calc(
      var(--app-viewport-height) - 40px - var(--safe-area-top) - var(--safe-area-bottom)
    );
    transform: translateX(-50%);
    overflow-y: auto;
    overscroll-behavior: contain;
    backdrop-filter: blur(12px);
    box-shadow: 0 16px 40px rgba(0, 0, 0, 0.38);
    animation: mobileUserMenuIn 0.2s ease;
  }

  .menu-meta-grid,
  .menu-stat-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .menu-header {
    flex-direction: row;
    justify-content: flex-start;
    text-align: left;
    padding: 12px 14px;
    gap: 8px;
  }

  .menu-body {
    padding: 12px;
    gap: 10px;
  }

  .menu-avatar {
    width: 44px;
    height: 44px;
  }

  .menu-user-info {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    min-width: 0;
  }

  .menu-username {
    font-size: 15px;
    margin-bottom: 4px;
  }

  .menu-level {
    justify-content: flex-start;
    font-size: 11px;
  }

  .menu-meta-item {
    padding: 8px 10px;
  }

  .menu-meta-label {
    font-size: 11px;
    margin-bottom: 4px;
  }

  .menu-meta-value {
    font-size: 12px;
  }

  .menu-sync-card {
    padding: 10px 12px;
  }

  .menu-sync-row {
    margin-bottom: 4px;
  }

  .menu-sync-title {
    font-size: 13px;
  }

  .menu-sync-time,
  .menu-sync-description {
    font-size: 12px;
  }

  .menu-stat-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 6px;
  }

  .menu-stat-item {
    gap: 3px;
    padding: 8px 4px;
    border-radius: 10px;
  }

  .menu-stat-value {
    font-size: 14px;
    line-height: 1;
  }

  .menu-stat-label {
    font-size: 10px;
  }

  .menu-item {
    padding: 10px 12px;
    font-size: 13px;
  }

  .menu-note {
    font-size: 11px;
  }
}

@media (max-width: 480px) {
  .user-info {
    padding-right: 6px;
  }

  .user-name {
    max-width: 56px;
  }

  .user-chevron {
    display: none;
  }

  .login-link {
    min-height: 34px;
    padding: 0 10px;
    gap: 6px;
  }

  .user-menu {
    width: min(300px, calc(100vw - 20px));
  }

  .menu-stat-grid {
    gap: 4px;
  }

  .menu-stat-item {
    padding: 7px 2px;
  }

  .menu-stat-value {
    font-size: 13px;
  }

  .menu-stat-label {
    font-size: 9px;
  }
}

@keyframes mobileUserMenuIn {
  from {
    opacity: 0;
    transform: translate(-50%, -8px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: translate(-50%, 0) scale(1);
  }
}
</style>
