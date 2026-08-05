const ERROR_MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: 'Identifiants invalides.',
  PERMISSION_DENIED: 'Permission insuffisante.',
  SITE_NOT_ALLOWED: 'Ce site n est pas autorise pour votre utilisateur.',
  SITE_NOT_IN_TENANT: 'Le site selectionne n appartient pas a votre tenant.',
  ROLE_NOT_IN_TENANT: 'Le role selectionne n appartient pas a votre tenant.',
  CATEGORY_NOT_FOUND: 'Categorie introuvable.',
  CATEGORY_NAME_EXISTS: 'Une categorie porte deja ce nom.',
  CATEGORY_NOT_IN_TENANT: 'La categorie selectionnee est invalide.',
  PRODUCT_NOT_FOUND: 'Produit introuvable.',
  PRODUCT_SKU_EXISTS: 'Ce SKU est deja utilise.',
  PRODUCT_BARCODE_EXISTS: 'Ce code-barres est deja utilise.',
  INVALID_PRODUCT_PRICES: 'Le prix de vente doit etre superieur ou egal au prix achat.',
  SUPPLIER_NOT_FOUND: 'Fournisseur introuvable.',
  SUPPLIER_NAME_EXISTS: 'Un fournisseur porte deja ce nom.',
  SETTINGS_NOT_FOUND: 'Parametres introuvables.',
  INVALID_CURRENCY: 'Devise invalide.',
  STOCK_INSUFFICIENT: 'Stock insuffisant.',
  SALE_NOT_FOUND: 'Vente introuvable.',
  SALE_ITEM_NOT_FOUND: 'Ligne de vente introuvable.',
  SALE_NOT_DRAFT: 'Cette vente ne peut plus etre modifiee.',
  SALE_NOT_VALIDATED: 'Le ticket est disponible uniquement pour une vente validee.',
  SALE_HAS_NO_ITEMS: 'La vente ne contient aucun produit.',
  PAYMENT_INSUFFICIENT: 'Le montant paye est insuffisant.',
  CASH_SESSION_NOT_OPEN: 'Ouvrez une session de caisse avant de vendre.',
  CASH_SESSION_ALREADY_OPEN: 'Une session de caisse est deja ouverte pour cet utilisateur et ce site.',
  CASH_SESSION_CLOSED: 'Cette session de caisse est fermee.',
};

export function apiErrorMessage(error: unknown) {
  const message = (error as { response?: { data?: { message?: string } } }).response?.data?.message;
  return message ? ERROR_MESSAGES[message] ?? message : 'Operation impossible.';
}
