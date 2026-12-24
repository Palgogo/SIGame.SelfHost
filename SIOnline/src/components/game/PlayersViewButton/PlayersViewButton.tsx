import * as React from 'react';
import localization from '../../../model/resources/localization';
import PlayersViewMode from '../../../model/PlayersViewMode';
import { useAppDispatch, useAppSelector } from '../../../state/hooks';
import { setPlayersViewMode } from '../../../state/settingsSlice';

const nextMode: Record<PlayersViewMode, PlayersViewMode> = {
	full: 'compact',
	compact: 'hidden',
	hidden: 'full',
};

/** Switches the players panel on this device: large, small, hidden. */
export default function PlayersViewButton(): JSX.Element {
	const appDispatch = useAppDispatch();
	const mode = useAppSelector(state => state.settings.playersViewMode);

	const titles: Record<PlayersViewMode, string> = {
		full: localization.playersFull,
		compact: localization.playersCompact,
		hidden: localization.playersHidden,
	};

	return (
		<button
			type="button"
			className={`sidecontrol_button playersViewButton standard imageButton ${mode}`}
			onClick={() => appDispatch(setPlayersViewMode(nextMode[mode]))}
			title={titles[mode]}
			aria-label={titles[mode]}
		>
			<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
				<circle cx="9" cy="7" r="4" fill={mode === 'full' ? 'currentColor' : 'none'} />
				<path d="M2 21V19C2 16.2 4.2 14 7 14H11C13.8 14 16 16.2 16 19V21" fill={mode === 'full' ? 'currentColor' : 'none'} />
				<path d="M16 3.5C17.8 4 19 5.4 19 7.2C19 9 17.8 10.4 16 10.9M19 14.5C20.8 15.2 22 16.9 22 19V21" />
				{mode === 'hidden' ? <path d="M3 3L21 21" stroke="#FF6B5E" strokeWidth="3" /> : null}
			</svg>
		</button>
	);
}
