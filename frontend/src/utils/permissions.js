export const isPrimaryOwner = (user) => Boolean(user && !user.shopOwner);

export const hasPermission = (user, permKey) => {
  if (!user) return false;
  if (!user.shopOwner) return true;
  return Boolean(user.permissions?.[permKey]);
};

