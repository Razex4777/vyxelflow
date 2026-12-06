import type { QuestionItem } from '../../types';
import { BooleanInput } from './BooleanInput';
import { OptionsInput } from './OptionsInput';
import { TextInput } from './TextInput';
import { AnsweredBadge } from './AnsweredBadge';

export const QuestionRenderer = ({
    q,
    onSubmit,
    disabled,
    isAnswered,
    answer,
}: {
    q: QuestionItem;
    onSubmit: (answer: string) => void;
    disabled: boolean;
    isAnswered: boolean;
    answer?: string;
}) => {
    if (isAnswered && answer) {
        return <AnsweredBadge answer={answer} />;
    }

    switch (q.type) {
        case 'boolean':
            return <BooleanInput onSubmit={onSubmit} disabled={disabled} />;
        case 'options':
            return <OptionsInput options={q.options || []} onSubmit={onSubmit} disabled={disabled} />;
        case 'text':
            return <TextInput onSubmit={onSubmit} disabled={disabled} />;
        default:
            return <TextInput onSubmit={onSubmit} disabled={disabled} />;
    }
};
