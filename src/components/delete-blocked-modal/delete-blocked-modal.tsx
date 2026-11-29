import { Modal } from '@/components/modal/modal';
import './delete-blocked-modal.scss';

export const DeleteBlockedModal = ({ onClose, orderId }: { onClose: () => void; orderId?: number | null }) => (
    <Modal
        title="Сейчас удалить нельзя"
        description="Покупатель сейчас оплачивает заказ с этим товаром. Удалить объявление можно, когда оплата пройдёт или заказ отменится."
        onClose={onClose}
        actions={<>
            <button type="button" class="delete-blocked-modal__ok" onClick={onClose}>Понятно</button>
            {orderId && <a href={`/orders/${orderId}`} data-link class="delete-blocked-modal__ok">К заказу</a>}
        </>}
    />
);
