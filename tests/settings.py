"""Run from the repository root with Django installed."""
import json
from pathlib import Path
from django.template import Context, Engine, Library

engine = Engine(dirs=['.'])
tags = Library()
tags.simple_tag(lambda name: name, name='app_asset_url')
engine.template_builtins.append(tags)
template = engine.get_template('snippets/upsell.html')


def render(settings):
    # Storefront hooks receive a context already bound to the checkout engine.
    context = Context({'request': {'path': '/checkout/'},
                       'app': {'settings': settings}}, use_l10n=False)
    with context.bind_template(Engine().from_string('')):
        return template.render(context).strip()


schema = json.loads(Path('manifest.json').read_text())['settings_schema']
fields = {field['name']: field for field in schema}
existing = dict(upsell_1_trigger_product_id=1001, upsell_1_product_id=2002,
                upsell_1_product_description='Gift', upsell_1_discount_coupon='SAVE',
                upsell_1_discount_value=5)
for key in ['upsell_1_trigger_product_id', 'upsell_1_product_id']:
    assert fields[key]['type'] == 'product' and fields[key]['required']
saved = {key: existing.get(key, field.get('default')) for key, field in fields.items()}
assert 'data-placement="form"' in render(saved)
saved['upsell_placement'] = 'summary'
assert all(saved[key] == value for key, value in existing.items())
for value in ['trigger="1001"', 'product="2002"', 'coupon="SAVE"', 'savings="5"',
              'message="Gift"', 'placement="summary"']:
    assert 'data-' + value in render(saved)
assert not render(dict(saved, upsell_paused=True))
assert render({k.replace('_1_', '_'): v for k, v in existing.items()}) == render(existing)
assert not render(dict(upsell_1_product_id=2, upsell_trigger_product_id=1))
print('Settings and template checks passed')
