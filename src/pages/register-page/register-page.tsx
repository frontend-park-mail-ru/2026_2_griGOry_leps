import { Component } from 'goget-vdom';
import './register-page.scss';

import { AuthHeader } from '@/components/auth-header/auth-header';
import { AuthCard } from '@/components/auth-card/auth-card';
import { AuthForm } from '@/components/auth-form/auth-form';
import { Button } from '@/components/button/button';
import { FormField } from '@/components/form-field/form-field';
import { FormNote } from '@/components/form-note/form-note';
import { PasswordRules, getPasswordRuleStates } from '@/components/password-rules/password-rules';
import { Tabs, getAuthTabs } from '@/components/tabs/tabs';

import { register } from '@/lib/api';
import {
    FormValidation, describeApiError, type FieldRule, type FormValues, LIMITS, sanitizePhone, validateEmail,
    validateName, validatePassword, validatePasswordRepeat, validatePhone,
} from '@/lib/forms';
import { redirect } from 'goget-router';
import { setUser } from '@/lib/user';

// Список и нормализация совпадают с checkPublicFirstName на сервере.
const PROFANE_NAME = /^(бля($|[дт])|пизд|ху[йеёияю]|нахуй|похуй|[её]ба|[её]бл|[её]бн|за[её]б|на[её]б|пид[ао]р|сука$|мудак|гандон|залуп|fuck|shit$|blyat|pizd|khuy|nahui|eblan|suka$)/u;
const LOOKALIKES: Record<string, string> = {
    a: 'а', b: 'в', c: 'с', e: 'е', h: 'н', k: 'к', m: 'м', o: 'о', p: 'р', t: 'т', x: 'х', y: 'у',
};
const PROFANITY_ERROR = 'Имя должно быть без ненормативной лексики';

function nameProfanityError(value: string): string {
    return value.toLowerCase().split(/\s+/u).some(part => {
        let word = part.replace(/[^\p{L}]/gu, '');
        if (/\p{Script=Cyrillic}/u.test(word)) {
            word = word.replace(/[abcehkmoptxy]/g, letter => LOOKALIKES[letter]);
        }
        return PROFANE_NAME.test(word);
    }) ? PROFANITY_ERROR : '';
}

const RULES: Record<string, FieldRule> = {
    first_name: { validate: value => nameProfanityError(value) || validateName(value), required: 'Введите имя' },
    phone: { validate: validatePhone, sanitize: sanitizePhone, required: 'Введите телефон' },
    email: { validate: validateEmail, required: 'Введите email' },
    password: { validate: validatePassword, required: 'Введите пароль' },
    passwordRepeat: {
        required: 'Повторите пароль',
        validate: (value, values) => validatePasswordRepeat(value, values.password ?? ''),
    },
};

export interface RegisterState {
    values: FormValues;
    errors: FormValues;
    formError: string;
    submitting: boolean;
}

export class RegisterPage extends Component<object, RegisterState> {
    validation: FormValidation;

    constructor(props: object) {
        super(props);

        this.validation = new FormValidation(RULES, () => this.syncValidation());
        this.state = {
            values: { ...this.validation.values },
            errors: {},
            formError: '',
            submitting: false,
        };
    }

    componentWillUnmount() {
        this.validation.destroy();
    }

    syncValidation() {
        this.setState({
            values: { ...this.validation.values },
            errors: { ...this.validation.errors },
        });
    }

    handleInput = (e: Event) => {
        const input = e.target as HTMLInputElement;
        this.validation.input(input.name, input.value);
        if (input.name === 'first_name') {
            const error = nameProfanityError(input.value);
            if (error || this.validation.errors.first_name === PROFANITY_ERROR) {
                this.validation.setError(input.name, error);
            }
        }
    };

    handleChange = (e: Event) => {
        this.validation.change((e.target as HTMLInputElement).name);
    };

    handleSubmit = async (e: SubmitEvent) => {
        e.preventDefault();
        this.setState({ formError: '' });

        const values = this.validation.validateAll();
        if (!values) return;

        this.setState({ submitting: true });
        try {
            const user = await register({
                first_name: values.first_name.trim().replace(/ {2,}/g, ' '),
                phone: values.phone,
                email: values.email.trim(),
                password: values.password,
            });
            setUser(user);
            redirect('/verify-email?sent=1');
        } catch (err) {
            const { field, message } = describeApiError(err, {
                fields: Object.keys(RULES),
                fallback: 'Не удалось зарегистрироваться. Попробуйте ещё раз',
                conflictMessages: {
                    email: 'Пользователь с таким Email уже существует',
                    phone: 'Этот номер уже зарегистрирован. Войдите или восстановите пароль',
                },
                byStatus: { 409: 'Пользователь с такими данными уже существует' },
            });
            if (field) this.validation.setError(field, message);
            else this.setState({ formError: message });
        } finally {
            this.setState({ submitting: false });
        }
    };

    fieldProps(name: string) {
        return {
            name,
            value: this.state.values[name],
            error: this.state.errors[name],
            onInput: this.handleInput,
            onChange: this.handleChange,
        };
    }

    render() {
        const { values, errors, formError, submitting } = this.state;
        // Текст ошибки под «Повторите пароль», а красная рамка у обоих полей
        const passwordMismatch = Boolean(errors.passwordRepeat) && Boolean(values.passwordRepeat);

        return (
            <div class="register-page">
                <AuthHeader />
                <div class="register-page__content">
                    <AuthCard title="Регистрация в GoGET" subtitle="Создайте аккаунт — это займёт меньше минуты">
                        <Tabs items={getAuthTabs('register')} />
                        <AuthForm
                            id="register-form"
                            error={formError}
                            onSubmit={this.handleSubmit}
                            footer={[
                                <Button type="submit" text="Зарегистрироваться" block disabled={submitting} />,
                                <FormNote
                                    text="Нажимая «Зарегистрироваться», вы соглашаетесь с"
                                    linkHref="/terms"
                                    linkText="условиями использования"
                                />,
                            ]}
                        >
                            <FormField
                                {...this.fieldProps('first_name')}
                                id="first-name-input"
                                maxLength={LIMITS.nameMax}
                                label="Имя или никнейм"
                                large
                                placeholder="Например, Иван"
                                autocomplete="given-name"
                                hint="Его увидят покупатели и продавцы"
                            />
                            <FormField
                                {...this.fieldProps('phone')}
                                id="phone-input"
                                label="Телефон"
                                large
                                type="tel"
                                placeholder="+7 900 000-00-00"
                                autocomplete="tel"
                                inputmode="tel"
                                hint="Покупатели смогут вам позвонить"
                            />
                            <FormField
                                {...this.fieldProps('email')}
                                id="email-input"
                                maxLength={LIMITS.emailMax}
                                label="Email"
                                large
                                type="email"
                                placeholder="name@mail.ru"
                                autocomplete="email"
                                hint="Для входа в аккаунт и связи с вами"
                            />
                            <FormField
                                {...this.fieldProps('password')}
                                id="password-input"
                                maxLength={LIMITS.passwordMax}
                                label="Пароль"
                                large
                                placeholder="Придумайте пароль"
                                autocomplete="new-password"
                                password
                                invalid={passwordMismatch}
                            >
                                <PasswordRules states={getPasswordRuleStates(values.password)} />
                            </FormField>
                            <FormField
                                {...this.fieldProps('passwordRepeat')}
                                id="password-repeat-input"
                                maxLength={LIMITS.passwordMax}
                                label="Повторите пароль"
                                large
                                placeholder="Ещё раз пароль"
                                autocomplete="new-password"
                                password
                            />
                        </AuthForm>
                    </AuthCard>
                </div>
            </div>
        );
    }
}
