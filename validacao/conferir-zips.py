from pathlib import Path
import zipfile, csv, io

download_dir=Path('validacao')
def read(path):
    with zipfile.ZipFile(path) as z:
        assert z.testzip() is None, path
        rows={n:list(csv.DictReader(io.StringIO(z.read(n).decode('utf-8-sig')),delimiter=';')) for n in z.namelist() if n.endswith('.csv')}
        for n in rows:
            assert z.read(n).startswith(b'\xef\xbb\xbf')
        assert {x['arquivo'] for x in rows['indice.csv']}==set(z.namelist())-{'indice.csv'}
        return rows,len(z.namelist())

def val(s): return round(float(s.replace(',','.')),2)
for month,count,total in [('10',13,41747.13),('09',9,85000.00)]:
    rows,n=read(download_dir/f'pacote_2026-{month}.zip')
    assert n==count
    b=rows['balancete.csv']
    assert round(sum(val(x['debitos']) for x in b),2)==round(sum(val(x['creditos']) for x in b),2)==total
    assert all(round(val(x['saldo_anterior_devedor'])-val(x['saldo_anterior_credor'])+val(x['debitos'])-val(x['creditos'])-val(x['saldo_atual_devedor'])+val(x['saldo_atual_credor']),2)==0 for x in b)
    j=rows['diario.csv']
    assert all(x['competencia']==f'2026-{month}' and x['data'].startswith(f'2026-{month}') for x in j)
    assert round(sum(val(x['valor'])*(1 if x['natureza']=='D' else -1) for x in j),2)==0
    if month=='10':
        assert rows['apoio_das.csv'][0]['das_com_segregacao']=='5440,41'
        assert rows['apoio_das.csv'][0]['das_sem_segregacao']=='7007,65'
        assert rows['dre_contabil.csv'][-1]['valor']=='-40277,13'
        assert rows['dre_gerencial.csv'][-1]['valor']=='-7405,22'
    else: assert 'apoio_das.csv' not in rows and 'dre_gerencial.csv' not in rows
    print(f'2026-{month}: CRC, indice, {count} arquivos, diario e balancete OK; D=C={total}')
with zipfile.ZipFile('validacao/zip-unicode.zip') as z:
    assert z.testzip() is None
    assert z.read('acentuação.csv').decode('utf-8-sig')=='a;b\r\nç;"x"\r\n'
print('ZIP Unicode: OK')
