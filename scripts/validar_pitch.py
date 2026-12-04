from pathlib import Path
from io import BytesIO
from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE
from PIL import Image
import zipfile
root=Path(__file__).resolve().parent.parent
prs=Presentation(root/'material-investidor/Fecho_ERP_pitch_investidor_v1.pptx')
assert len(prs.slides)==9
sw,sh=prs.slide_width,prs.slide_height
pics=[];overflow=[]
for index,slide in enumerate(prs.slides,1):
 for shape in slide.shapes:
  if shape.shape_type==MSO_SHAPE_TYPE.PICTURE:
   actual=shape.width/shape.height
   with Image.open(BytesIO(shape.image.blob)) as im: source=im.width/im.height
   pics.append((index,round(actual,4),round(source,4)))
   assert abs(actual-source)<0.015,(index,actual,source)
  elif shape.shape_type==MSO_SHAPE_TYPE.TEXT_BOX:
   if shape.left<0 or shape.top<0 or shape.left+shape.width>sw or shape.top+shape.height>sh:overflow.append((index,shape.name))
assert not overflow,overflow
with zipfile.ZipFile(root/'material-investidor'/'Fecho_ERP_pitch_investidor_v1.pptx') as z: assert z.testzip() is None
print('9 slides; aspect ratios preserved for',len(pics),'images; text boxes within slide; PPTX CRC OK')
