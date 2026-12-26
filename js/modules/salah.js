// صفة الصلاة الشاملة
import { SALAH } from '../data/salah.js';
import { renderGuide } from '../core/guide.js';
import { t } from '../core/i18n.js';
import { icon } from '../core/icons.js';
export async function mount(view, ctx) {
  renderGuide(view, {
    title: t('salah'), sub: 'صفة صلاة النبي ﷺ: الفروض والنوافل والصلوات الخاصة، مع الأركان والواجبات والسنن والمبطلات، على مذهب الإمام أحمد', data: SALAH, key: 'salahTab', arg: ctx.arg,
    simLink: (id) => ['sifa', 'arkan', 'fard'].includes(id) ? `<a class="btn primary" href="#sim3d-salah">${icon('sim3d')}<span>شاهد الصلاة بمحاكاة ثلاثية الأبعاد</span></a>` : '',
  });
}
