import { Component } from 'goget-vdom';
import { getSellerAutoReply, saveSellerAutoReply, type SellerAutoReply } from '@/lib/api';
import { CheckboxField } from '@/components/checkbox-field/checkbox-field';
import { TextareaField } from '@/components/textarea-field/textarea-field';

const maxLength = 500;

interface State {
    saved: SellerAutoReply | null;
    draft: SellerAutoReply;
    loading: boolean;
    saving: boolean;
    loadError: boolean;
    saveError: string;
    fieldError: string;
    savedNotice: boolean;
}

export class SellerAutoReplyForm extends Component<Record<string, never>, State> {
    state: State = {
        saved: null, draft: { enabled: false, text: '' }, loading: true, saving: false,
        loadError: false, saveError: '', fieldError: '', savedNotice: false,
    };

    componentDidMount() {
        void this.load();
    }

    private load = async () => {
        this.setState({ loading: true, loadError: false });
        try {
            const saved = await getSellerAutoReply();
            this.setState({ saved, draft: saved });
        } catch {
            this.setState({ loadError: true });
        } finally {
            this.setState({ loading: false });
        }
    };

    private change(patch: Partial<SellerAutoReply>) {
        this.setState(prev => ({
            draft: { ...prev.draft, ...patch }, fieldError: '', savedNotice: false,
        }));
    }

    private canSave() {
        const { draft, saved, saving, saveError } = this.state;
        return !saving && saved !== null && (
            saveError !== '' || draft.enabled !== saved.enabled || draft.text !== saved.text
        );
    }

    private save = async (event: Event) => {
        event.preventDefault();
        if (!this.canSave()) return;
        const { draft } = this.state;
        const text = draft.text.trim();
        if (draft.enabled && !text) {
            this.setState({ fieldError: 'Напишите текст автоответа' });
            return;
        }
        if ([...text].length > maxLength || text.includes('\u0000')) {
            this.setState({ fieldError: 'Введите обычный текст до 500 символов' });
            return;
        }
        this.setState({ saving: true, saveError: '', fieldError: '', savedNotice: false });
        try {
            const next = await saveSellerAutoReply({ enabled: draft.enabled, text });
            this.setState({ saved: next, draft: next, savedNotice: true });
        } catch {
            this.setState({ saveError: 'Не удалось сохранить автоответ. Попробуйте ещё раз' });
        } finally {
            this.setState({ saving: false });
        }
    };

    render() {
        const { loading, loadError, draft, saved, saving, saveError, fieldError, savedNotice } = this.state;
        return (
            <form class="profile-edit__card" novalidate onSubmit={this.save} aria-labelledby="seller-auto-reply-title">
                <div class="profile-edit__section-text">
                    <h2 class="profile-edit__card-title" id="seller-auto-reply-title">Автоответ продавца</h2>
                    <p class="profile-edit__section-caption">
                        Отправим его один раз, когда покупатель впервые напишет в диалоге.
                    </p>
                </div>
                {loading && <p role="status">Загружаем настройки…</p>}
                {loadError && (
                    <div class="profile-edit__field">
                        <p class="profile-edit__error" role="alert">Не удалось загрузить автоответ</p>
                        <div class="profile-edit__actions">
                            <button type="button" class="profile-edit__cancel" onClick={this.load}>Повторить</button>
                        </div>
                    </div>
                )}
                {saved && (
                    <fieldset class="profile-edit__reply-fields" disabled={saving}>
                        <CheckboxField name="auto_reply_enabled" label="Включить автоответ" value={draft.enabled}
                            onChange={enabled => this.change({ enabled })} />
                        <TextareaField id="seller-auto-reply-text" name="auto_reply_text" label="Текст автоответа"
                            placeholder="Здравствуйте! Спасибо за сообщение. Отвечу, как только смогу."
                            value={draft.text} maxLength={maxLength} countCodePoints height={120}
                            disabled={saving} error={fieldError}
                            onInput={event => this.change({ text: (event.target as HTMLTextAreaElement).value })} />
                        {saveError && <p class="profile-edit__error" role="alert">{saveError}</p>}
                        {savedNotice && <p class="profile-edit__email-confirmed" role="status">Автоответ сохранён</p>}
                        <div class="profile-edit__actions">
                            <button type="submit" class="profile-edit__save" disabled={!this.canSave()}>
                                {saving ? 'Сохраняем…' : 'Сохранить автоответ'}
                            </button>
                        </div>
                    </fieldset>
                )}
            </form>
        );
    }
}
