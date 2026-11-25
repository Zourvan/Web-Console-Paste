export interface InputAdapter {
  id: string;
  canHandle(el: Element | null, win?: Window): boolean;
  focus(): Promise<void> | void;
  typeChar(char: string): Promise<void> | void;
  typeText?(text: string): Promise<void> | void;
  verified(): boolean;
}

export interface OutputAdapter {
  id: string;
  canHandle(el: Element | null, win?: Window): boolean;
  readAll(): string;
  readVisible?(): string;
  readSelection?(): string;
  supportsLiveCapture(): boolean;
  verified(): boolean;
}
