// صفة العمرة والحج
import { HAJJ } from '../data/hajj.js';
import { renderGuide } from '../core/guide.js';
import { t } from '../core/i18n.js';
import { icon } from '../core/icons.js';
export async function mount(view, ctx) {
  renderGuide(view, {
    title: t('hajj'), sub: 'المناسك خطوة بخطوة من المواقيت والإحرام حتى طواف الوداع، مع التنبيه على الأخطاء الشائعة، على مذهب الإمام أحمد', data: HAJJ, key: 'hajjTab', arg: ctx.arg,
    simLink: (id) => id === 'umrah' || id === 'mawaqit' ? `<a class="btn primary" href="#sim3d-umrah">${icon('sim3d')}<span>عِش العمرة بمحاكاة ثلاثية الأبعاد</span></a> <a class="btn" href="#sim3d-explore">${icon('hajj')}<span>استكشف مكة والمسجد الحرام</span></a>` : id === 'hajj' ? `<a class="btn primary" href="#sim3d-hajj">${icon('sim3d')}<span>عِش الحج بمحاكاة ثلاثية الأبعاد</span></a> <a class="btn" href="#sim3d-explore">${icon('hajj')}<span>استكشف مكة والمسجد الحرام</span></a>` : '',
  });
}
