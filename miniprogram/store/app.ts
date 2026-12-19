export interface PendingSpecimenFilter {
  borrowable?: boolean;
  categoryId?: number;
  keyword?: string;
}

class AppStore {
  private pendingSpecimenFilter: PendingSpecimenFilter | null = null;

  setPendingSpecimenFilter(filter: PendingSpecimenFilter | null): void {
    this.pendingSpecimenFilter = filter;
  }

  consumePendingSpecimenFilter(): PendingSpecimenFilter | null {
    const filter = this.pendingSpecimenFilter;
    this.pendingSpecimenFilter = null;
    return filter;
  }
}

export const appStore = new AppStore();
