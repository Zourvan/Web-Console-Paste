/** URL / title heuristics for VMware HTML Console (no DOM required). */

export function isVsphereWebConsoleUrl(url: string, title = ''): boolean {
  const hay = `${url} ${title}`.toLowerCase();
  return (
    hay.includes('webconsole.html') ||
    hay.includes('/ui/webconsole') ||
    hay.includes('wmks') ||
    (hay.includes('vsphere') && hay.includes('console')) ||
    hay.includes('esxi') && hay.includes('console')
  );
}

export function vsphereDebuggerCapability(
  tabId: number,
  url: string,
  title = '',
): {
  tabId: number;
  url: string;
  title: string;
  adapterId: string;
  canType: boolean;
  canReadOutput: boolean;
  needsDebugger: boolean;
  verified: boolean;
  details: string;
} {
  return {
    tabId,
    url,
    title,
    adapterId: 'webmks',
    canType: false,
    canReadOutput: false,
    needsDebugger: true,
    verified: false,
    details:
      'VMware Web Console detected — use Attach Debugger, focus the console canvas, then Start',
  };
}
