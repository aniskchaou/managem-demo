const { SystemSetting } = require('../models');

const DEFAULT_PLAN_CONFIG = {
  free: { monthlyPrice: 0, yearlyPrice: 0, maxMembers: 5, maxProjects: 3, storageLimit: 1073741824 },
  premium: { monthlyPrice: 12, yearlyPrice: 120, maxMembers: 50, maxProjects: 25, storageLimit: 53687091200 },
  enterprise: { monthlyPrice: 99, yearlyPrice: 990, maxMembers: 250, maxProjects: 100, storageLimit: 214748364800 },
};

async function getPlanConfig(plan) {
  const normalized = ['free', 'premium', 'enterprise'].includes(plan) ? plan : 'free';
  const setting = await SystemSetting.findOne({ where: { category: 'plan-config', key: normalized } });
  const stored = setting?.value && typeof setting.value === 'object' ? setting.value : {};
  return { ...DEFAULT_PLAN_CONFIG[normalized], ...stored };
}

async function getPlanLimits(plan) {
  const cfg = await getPlanConfig(plan);
  return {
    maxMembers: Number(cfg.maxMembers || 0),
    maxProjects: Number(cfg.maxProjects || 0),
    storageLimit: Number(cfg.storageLimit || 0),
  };
}

async function getPlanPricing(plan) {
  const cfg = await getPlanConfig(plan);
  return {
    monthly: Number(cfg.monthlyPrice || 0),
    yearly: Number(cfg.yearlyPrice || 0),
  };
}

module.exports = {
  getPlanConfig,
  getPlanLimits,
  getPlanPricing,
  DEFAULT_PLAN_CONFIG,
};
