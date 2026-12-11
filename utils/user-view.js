export function toPublicUser(user) {
  return {
    id: user._id.toString(),
    fullName: user.fullName,
    email: user.email,
    department: user.department,
    role: user.role,
    sellerProfile: user.sellerProfile,
    avatar: user.avatar,
    isAvailable: user.isAvailable,
    createdAt: user.createdAt,
  };
}

export function toProfileUser(user) {
  return {
    id: user._id.toString(),
    fullName: user.fullName,
    department: user.department,
    role: user.role,
    sellerProfile: user.sellerProfile,
    avatar: user.avatar,
    isAvailable: user.isAvailable,
    createdAt: user.createdAt,
  };
}
