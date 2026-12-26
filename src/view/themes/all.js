import { each } from '../load.js';
import { MEAL } from '../../core/hidden.js';
await each(['./themes/leg.js', './themes/knee.js', './themes/ribs.js', './themes/throat.js', './themes/gut.js', './themes/ice.js', './themes/back.js', './themes/ways.js', './themes/cable.js', ...(MEAL ? ['./themes/bite_end.js'] : [])]);
