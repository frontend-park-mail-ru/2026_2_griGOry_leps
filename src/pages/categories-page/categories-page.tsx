import './categories-page.scss';

import { Breadcrumbs } from '@/components/breadcrumbs/breadcrumbs';
import { CategoryCardFull } from '@/components/category-card-full/category-card-full';
import type { Category } from '@/lib/catalog';
import { plural } from '@/lib/core';

export const CategoriesPage = ({ categories }: { categories: Category[] }) => (
    <div class="categories-page">
        <Breadcrumbs flush strong items={[{ label: 'Главная', href: '/' }, { label: 'Все категории' }]} />

        <div class="categories-page__head">
            <a href="/" data-link class="categories-page__back" aria-label="На главную">←</a>
            <h1 class="categories-page__title">Все категории</h1>
            <span class="categories-page__count">{`${categories.length} ${plural(categories.length, ['категория', 'категории', 'категорий'])}`}</span>
        </div>

        <nav class="categories-page__list" aria-label="Категории">
            {categories.map(({ slug, name }) => (
                <a key={slug} class="categories-page__row" href={`/category/${encodeURIComponent(slug)}`} data-link>
                    {name}<span aria-hidden="true">›</span>
                </a>
            ))}
        </nav>

        <div class="categories-page__grid">
            {categories.map((category) => <CategoryCardFull key={category.slug} {...category} />)}
        </div>
    </div>
);
