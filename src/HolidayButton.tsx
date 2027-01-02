import { useApp } from './app-context'

/** Holiday mode: a palm tree, without a sun, because that one stands for the light mode. */
export const PALM = 'M12.6 20.5c-.9-4-.7-7.8.7-11.4M13.3 9.1C11.6 6.7 8.6 6.2 6 7.9c2.7-.3 5.1.1 7.3 1.2ZM13.3 9.1c-.5-3 .7-5.3 3.3-6.1-1.4 1.8-2.4 3.8-3.3 6.1ZM13.3 9.1c2.1-1.9 4.9-1.9 7 0-2.5-.5-4.8-.5-7 0ZM13.3 9.1c-3 .6-4.9 2.5-5.2 5.4 1.4-2.3 3.1-4.1 5.2-5.4ZM13.3 9.1c2.6.9 4.1 2.8 4.1 5.6-1-2.2-2.4-4.1-4.1-5.6ZM5.5 20.5h13'
export function HolidayButton({ on, onPress }: { on: boolean; onPress: () => void }) {
  const { sure } = useApp()
  const ask = () => sure(on
    ? { title: 'Back from your holiday?', text: 'Today is still free: what you do counts, and what you don’t do costs nothing. From tomorrow on, your habits count as usual.', yes: 'Switch it off', calm: true, run: onPress }
    : { title: '🌴 Switch on holiday mode?', text: 'For a time in which you won’t be as active. Your habits pause, and your streaks, momentum and days on fire stay as they are. What you do anyway still counts.', lines: ['Tasks go on as usual, overdue ones too.', 'It lasts until you press the palm tree again.'], yes: 'Confirm', calm: true, run: onPress })
  return <button className={`tool holiday ${on ? 'on' : ''}`} aria-label={on ? 'Holiday mode is on. Switch it off' : 'Switch on holiday mode'} aria-pressed={on} title={on ? 'Holiday mode is on' : 'Holiday mode'} onClick={ask}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={PALM} /></svg></button>
}
