export type AppStatusTone = "muted" | "accent";

export type AppStatusAction = {
  labelKey: string;
  onClick: () => void;
};

export type AppStatusMessage = {
  tone: AppStatusTone;
  key: string;
  params?: Record<string, string | number>;
  action?: AppStatusAction;
};

export const hiddenStatusStripMessageKey = "status.hidden";
