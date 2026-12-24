import * as React from 'react';
import State from '../../../state/State';
import { connect } from 'react-redux';
import AutoSizedText from '../../common/AutoSizedText/AutoSizedText';
import ThemeInfo from '../../../model/ThemeInfo';
import { useAppDispatch, useAppSelector } from '../../../state/hooks';
import { toggleQuestion } from '../../../state/room2Slice';
import { selectQuestion } from '../../../state/serverActions';
import fitQuestionTable from '../../../utils/fitQuestionTable';

import './RoundTable.scss';

interface RoundTableProps {
	roundInfo: ThemeInfo[];
	isSelectable: boolean;
	activeThemeIndex: number;
	actionQuestionIndex: number;
	isHexagonal: boolean;
}

const mapStateToProps = (state: State) => ({
	roundInfo: state.table.roundInfo,
	isSelectable: state.table.isSelectable,
	activeThemeIndex: state.table.activeThemeIndex,
	actionQuestionIndex: state.table.actionQuestionIndex,
	isHexagonal: state.settings.theme.table.isHexagonal || false,
});

export function RoundTable(props: RoundTableProps) {
	const room = useAppSelector(state => state.room2);
	const appDispatch = useAppDispatch();

	// Toggles all theme questions: hides available questions on click and restores them on a repeated click until another element is edited.
	const [themeMemory, setThemeMemory] = React.useState<{ themeIndex: number; indices: number[] } | null>(null);

	const tableRef = React.useRef<HTMLDivElement>(null);
	const [size, setSize] = React.useState({ width: 0, height: 0 });

	React.useEffect(() => {
		const table = tableRef.current;

		if (!table || typeof ResizeObserver === 'undefined') {
			return undefined;
		}

		const observer = new ResizeObserver(() => setSize({ width: table.clientWidth, height: table.clientHeight }));
		observer.observe(table);

		return () => observer.disconnect();
	}, []);

	const onThemeHeaderClick = (themeIndex: number) => {
		if (!room.isEditTableEnabled) {
			return;
		}

		if (themeMemory?.themeIndex === themeIndex) {
			themeMemory.indices.forEach(questionIndex => {
				appDispatch(toggleQuestion({ themeIndex, questionIndex }));
			});
			setThemeMemory(null);
			return;
		}

		const indices = props.roundInfo[themeIndex].questions
			.map((q, idx) => (q > -1 ? idx : -1))
			.filter(idx => idx > -1);

		if (indices.length === 0) {
			setThemeMemory(null);
			return;
		}

		indices.forEach(questionIndex => {
			appDispatch(toggleQuestion({ themeIndex, questionIndex }));
		});

		setThemeMemory({ themeIndex, indices });
	};

	const onSelectQuestion = (themeIndex: number, questionIndex: number) => {
		setThemeMemory(null);

		if (room.isEditTableEnabled) {
			appDispatch(toggleQuestion({ themeIndex, questionIndex }));
			return;
		}

		if (!props.isSelectable) {
			return;
		}

		const quest = props.roundInfo[themeIndex].questions[questionIndex];

		if (quest === -1) {
			return;
		}

		appDispatch(selectQuestion({ themeIndex, questionIndex }));
	};

	const columnCount = Math.max(1, ...props.roundInfo.map(t => t.questions.length));

	// On a portrait phone played questions and finished themes leave the table and the rest grows.
	// They stay while the table is edited, because a played question can be restored there.
	const isQuestionShown = (themeIndex: number, questionIndex: number) =>
		room.isEditTableEnabled ||
		props.roundInfo[themeIndex].questions[questionIndex] > -1 ||
		(themeIndex === props.activeThemeIndex && questionIndex === props.actionQuestionIndex);

	const shownCounts = props.roundInfo.map((t, ti) => t.questions.filter((_, qi) => isQuestionShown(ti, qi)).length);
	const longestPrice = Math.max(3, ...props.roundInfo.flatMap(t => t.questions).map(q => q.toString().length));
	const portrait = fitQuestionTable(shownCounts.filter(count => count > 0), size.width, size.height, longestPrice);

	return (
		<div
			ref={tableRef}
			className={`roundTable ${props.isSelectable ? 'selectable' : ''} ${props.isHexagonal ? 'hexagonal' : ''}`}
			style={{
				'--hex-cols': columnCount,
				'--portrait-cols': portrait.columns,
				'--caption-height': `${portrait.captionHeight}px`,
			} as React.CSSProperties}>
			{props.roundInfo.map((themeInfo, themeIndex) => {
				const className = themeIndex % 2 === 0 ? 'right' : 'left';
				const hasQuestions = themeInfo.questions.some(q => q > -1);

				const isRemembered = themeMemory?.themeIndex === themeIndex;
				const isThemeEditable = room.isEditTableEnabled && (hasQuestions || isRemembered);
				const isExtended = props.isHexagonal && themeIndex % 2 === 1;
				const themeClassName = `roundTableCell themeHeader ${isThemeEditable ? 'editable' : ''} ${hasQuestions ? 'active' : ''} ${isExtended ? 'extended' : ''}`;

				const rowStyle = { '--lines': Math.ceil(shownCounts[themeIndex] / portrait.columns) } as React.CSSProperties;

				return (<div
					key={themeIndex}
					className={`roundTableRow ${className} ${shownCounts[themeIndex] === 0 ? 'finished' : ''}`}
					style={rowStyle}>
					<div
						className={themeClassName}
						onClick={() => onThemeHeaderClick(themeIndex)}>
						<AutoSizedText minFontSize={8} maxFontSize={60}>
							{hasQuestions || room.isEditTableEnabled ? themeInfo.name : ''}
						</AutoSizedText>
					</div>

					{/* On odd rows the header itself extends over the half-cell offset */}

					<div className="questions">{themeInfo.questions.map((question, questionIndex) => {
						const isActive = question > -1;

						const isBlinking = themeIndex === props.activeThemeIndex &&
							questionIndex === props.actionQuestionIndex;

						const questionClassName = 'roundTableCell questHeader ' +
							`${room.isEditTableEnabled ? 'editable' : ''} ${isActive ? 'active' : ''} ${isBlinking ? 'blink' : ''} ` +
							`${isQuestionShown(themeIndex, questionIndex) ? '' : 'played'}`;

						// Parent div is needed for padding with percentages to work correctly
						return (
							<div key={questionIndex} className={questionClassName}>
								<AutoSizedText
									minFontSize={8}
									maxFontSize={144}
									onClick={() => onSelectQuestion(themeIndex, questionIndex)}>
									{isActive ? question.toString() : ''}
								</AutoSizedText>
							</div>
						);
					})}</div>

					{props.isHexagonal && themeIndex % 2 === 0 ? <div className="hexSpacer" /> : null}
				</div>);
			})}
		</div>
	);
}

export default connect(mapStateToProps)(RoundTable);
