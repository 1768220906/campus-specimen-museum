type LegalTab = 'tos' | 'privacy';

interface TabTapEvent {
  currentTarget: {
    dataset: Record<string, any>;
  };
}

const TAB_TITLES: Record<LegalTab, string> = {
  tos: '用户服务协议',
  privacy: '隐私政策',
};

Page({
  data: {
    activeTab: 'tos' as LegalTab,
  },

  onLoad(options: Record<string, string | undefined>) {
    const tab: LegalTab = options && options.tab === 'privacy' ? 'privacy' : 'tos';
    this.applyTab(tab, false);
  },

  onSwitchTab(e: TabTapEvent) {
    const next: LegalTab = e.currentTarget.dataset.tab === 'privacy' ? 'privacy' : 'tos';
    if (next === this.data.activeTab) return;
    this.applyTab(next, true);
  },

  applyTab(tab: LegalTab, scrollTop: boolean) {
    this.setData({ activeTab: tab });
    wx.setNavigationBarTitle({ title: TAB_TITLES[tab] });
    if (scrollTop) {
      wx.pageScrollTo({ scrollTop: 0, duration: 200 });
    }
  },
});
