import { useMemo } from 'react';
import { Compare } from './Compare';
import { Controls } from './Controls';
import { CopySave } from './CopySave';
import { Panels } from './Panels';
import { colorsOf } from './ramp';
import { useRamp } from './store';
import { SettingsSection } from './SettingsSection';
import { copy, useMessage } from './messages';

export function App() {
  const settings = useRamp(state => state.settings);
  const markOutside = useRamp(state => state.markOutside);
  const all = useMemo(() => colorsOf(settings), [settings]);
  const colors = all.map(([color]) => color), outside = all.map(([, out]) => markOutside && out);
  const [message, say] = useMessage();
  const copyColor = async (color: string) => say(await copy(color, `Copied ${color}`));
  return <>
    <Controls settings={settings} />
    <Panels settings={settings} colors={colors} outside={outside} copyColor={copyColor} />
    <SettingsSection settings={settings} colors={colors} />
    <CopySave settings={settings} colors={colors} />
    <Compare copyColor={copyColor} message={message} />
  </>;
}
