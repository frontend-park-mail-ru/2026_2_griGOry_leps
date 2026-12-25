import { Component } from 'goget-vdom';
import { Button } from '@/components/button/button';
import { CheckboxField } from '@/components/checkbox-field/checkbox-field';
import { getCategoryTree, type CategoryNode, type SearchFilters } from '@/lib/api';
import { categoryPath } from '@/lib/listings';
import { validatePrices } from './search-price';

const deliveryOptions = [
    { label: 'С доставкой', value: true },
    { label: 'Без доставки', value: false },
];

function collectCategoryIds(nodes: CategoryNode[]): number[] {
    return nodes.flatMap(node => [node.id, ...collectCategoryIds(node.children)]);
}

interface DrawerProps {
    filters: SearchFilters;
    onClose: () => void;
    onApply: (filters: SearchFilters) => void;
}

interface DrawerState {
    categories: CategoryNode[];
    status: 'loading' | 'ready' | 'error';
    draft: SearchFilters;
    expandedCategory?: number;
}

export class FilterDrawer extends Component<DrawerProps, DrawerState> {
    state: DrawerState = {
        categories: [],
        status: 'loading',
        draft: { ...this.props.filters },
        expandedCategory: this.props.filters.category_id,
    };

    private dialog: HTMLDialogElement | null = null;

    private setDialog = (el: HTMLElement | null) => {
        this.dialog = el as HTMLDialogElement | null;
    };


    componentDidMount() {
        this.dialog?.showModal();
        document.body.classList.add('body--modal-open');
        void this.loadCategories();
    }

    componentWillUnmount() {
        this.dialog?.close();
        document.body.classList.remove('body--modal-open');
    }

    private loadCategories = async () => {
        this.setState({ status: 'loading' });
        try {
            this.setState({ categories: await getCategoryTree(), status: 'ready' });
        } catch {
            this.setState({ status: 'error' });
        }
    };

    update = (patch: Partial<SearchFilters>) => {
        this.setState(({ draft }) => ({ draft: { ...draft, ...patch } }));
    };

    handleInput = (field: 'city' | 'price_min' | 'price_max') => (event: Event) => {
        const input = event.currentTarget as HTMLInputElement;
        const value = field === 'city' ? input.value : input.value.replace(',', '.');
        this.update({ [field]: value });
    };

    render() {
        const { onClose, onApply } = this.props;
        const { draft, categories, status } = this.state;
        const allCategoryIds = collectCategoryIds(categories);
        const selectedIds = new Set(
            draft.category_ids ?? (draft.category_id ? [draft.category_id] : []),
        );
        const allSelected = allCategoryIds.length > 0
            && allCategoryIds.every(id => selectedIds.has(id));
        const { priceMinError, priceMaxError } = validatePrices(draft.price_min, draft.price_max);
        const path = categoryPath(categories, this.state.expandedCategory ?? 0);
        const levels = [categories, ...path.map(node => node.children)]
            .filter(nodes => nodes.length);

        return (
            <dialog
                class="filter-drawer"
                ref={this.setDialog}
                aria-labelledby="filter-heading"
                onCancel={(event: Event) => {
                    event.preventDefault();
                    onClose();
                }}
                onClick={(event: MouseEvent) => {
                    if (event.target === event.currentTarget) onClose();
                }}
            >
                <form
                    class="filter-drawer__form"
                    onSubmit={(event: Event) => {
                        event.preventDefault();
                        if (priceMinError || priceMaxError) return;
                        onApply({ ...draft, city: draft.city?.trim() });
                    }}
                >
                    <div class="filter-drawer__head">
                        <h2 class="filter-drawer__title" id="filter-heading">Фильтры</h2>
                        <button
                            type="button"
                            class="filter-drawer__close"
                            aria-label="Закрыть"
                            onClick={onClose}
                        >×</button>
                    </div>

                    <div class="filter-drawer__body">
                        <fieldset class="filter-drawer__group">
                            <legend class="filter-drawer__legend">Категория</legend>
                            {allCategoryIds.length > 0 && (
                                <CheckboxField
                                    name="all_categories"
                                    label="Все категории"
                                    value={allSelected}
                                    onChange={checked => this.update({
                                        category_id: undefined,
                                        category_ids: checked ? allCategoryIds : undefined,
                                    })}
                                />
                            )}

                            {levels.map((nodes, levelIndex) => (
                                <div key={nodes[0].id} class="filter-drawer__choices">
                                    {nodes.map(node => {
                                        const isExpanded = path.some(item => item.id === node.id);
                                        const inputId = `filter-category-${node.id}`;

                                        return (
                                            <div key={node.id} class="filter-drawer__category-row">
                                                <input
                                                    id={inputId}
                                                    class="checkbox-field__input"
                                                    type="checkbox"
                                                    name="category"
                                                    aria-label={node.name}
                                                    checked={selectedIds.has(node.id)}
                                                    onChange={(event: Event) => {
                                                        const next = new Set(selectedIds);
                                                        const input = event.currentTarget as HTMLInputElement;

                                                        if (input.checked) {
                                                            next.add(node.id);
                                                        } else {
                                                            next.delete(node.id);
                                                        }

                                                        this.update({
                                                            category_id: undefined,
                                                            category_ids: next.size ? [...next] : undefined,
                                                        });
                                                    }}
                                                />

                                                {node.children.length > 0 ? (
                                                    <button
                                                        type="button"
                                                        class="filter-drawer__category-name"
                                                        aria-expanded={String(isExpanded)}
                                                        aria-label={`${isExpanded ? 'Свернуть' : 'Раскрыть'} подкатегории: ${node.name}`}
                                                        onClick={() => this.setState({
                                                            expandedCategory: isExpanded
                                                                ? path[levelIndex - 1]?.id
                                                                : node.id,
                                                        })}
                                                    >
                                                        {node.name}
                                                    </button>
                                                ) : (
                                                    <label for={inputId}>{node.name}</label>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            ))}

                            {status === 'loading' && <p>Загружаем категории…</p>}

                            {status === 'error' && (
                                <div>
                                    Не удалось загрузить категории.{' '}
                                    <button
                                        type="button"
                                        class="search-filters__reset"
                                        onClick={this.loadCategories}
                                    >Повторить</button>
                                </div>
                            )}
                        </fieldset>

                        <fieldset class="filter-drawer__group">
                            <legend class="filter-drawer__legend">Цена, ₽</legend>

                            <div class="filter-drawer__prices">
                                <input
                                    class="filter-drawer__input"
                                    type="text"
                                    inputmode="decimal"
                                    name="price_min"
                                    aria-label="Цена от"
                                    aria-invalid={priceMinError ? 'true' : undefined}
                                    aria-describedby={priceMinError ? 'price-min-error' : undefined}
                                    placeholder="от"
                                    value={draft.price_min ?? ''}
                                    onInput={this.handleInput('price_min')}
                                />
                                <input
                                    class="filter-drawer__input"
                                    type="text"
                                    inputmode="decimal"
                                    name="price_max"
                                    aria-label="Цена до"
                                    aria-invalid={priceMaxError ? 'true' : undefined}
                                    aria-describedby={priceMaxError ? 'price-max-error' : undefined}
                                    placeholder="до"
                                    value={draft.price_max ?? ''}
                                    onInput={this.handleInput('price_max')}
                                />
                            </div>

                            {priceMinError && (
                                <p id="price-min-error" class="filter-drawer__error" role="alert">
                                    {priceMinError}
                                </p>
                            )}
                            {priceMaxError && (
                                <p id="price-max-error" class="filter-drawer__error" role="alert">
                                    {priceMaxError}
                                </p>
                            )}
                        </fieldset>

                        <label class="filter-drawer__group">
                            <span class="filter-drawer__legend">Город</span>
                            <input
                                class="filter-drawer__input"
                                name="city"
                                placeholder="Любой город"
                                value={draft.city ?? ''}
                                onInput={this.handleInput('city')}
                            />
                        </label>

                        <fieldset class="filter-drawer__group">
                            <legend class="filter-drawer__legend">Доставка</legend>
                            {deliveryOptions.map(option => (
                                <CheckboxField
                                    key={option.label}
                                    name="has_delivery"
                                    label={option.label}
                                    value={draft.has_delivery === option.value}
                                    onChange={checked => this.update({
                                        has_delivery: checked ? option.value : undefined,
                                    })}
                                />
                            ))}
                        </fieldset>
                    </div>

                    <div class="filter-drawer__actions">
                        <Button
                            variant="secondary"
                            text="Сбросить"
                            onClick={() => this.setState({
                                draft: { sort: draft.sort },
                                expandedCategory: undefined,
                            })}
                        />
                        <Button type="submit" text="Показать объявления" />
                    </div>
                </form>
            </dialog>
        );
    }
}
