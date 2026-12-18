import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';

import { MenuItemType } from '../menu-item-type.model';
import { AbstractMenuProvider, PartialMenuSection } from '../menu-provider.model';

@Injectable()
export class OmeMenuProvider extends AbstractMenuProvider {
  public getSections(): Observable<PartialMenuSection[]> {
    return of([{ visible: true, model: { type: MenuItemType.LINK, text: 'menu.section.ome', link: '/ome' } }]);
  }
}
