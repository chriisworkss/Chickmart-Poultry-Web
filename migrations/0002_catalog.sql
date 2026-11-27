INSERT INTO workspaces(id,mode) VALUES('market','market'),('template','market');
INSERT INTO categories(workspace,id,name,icon)
SELECT w.id,c.* FROM workspaces w CROSS JOIN (
  SELECT 'poultry','Poultry','birds.png' UNION ALL SELECT 'eggs','Eggs','eggs.png'
  UNION ALL SELECT 'chicks','Chicks','chick.png' UNION ALL SELECT 'ducks','Ducks','ducks.png'
  UNION ALL SELECT 'feeds','Poultry Feeds','feed.png'
) c;
INSERT INTO categories SELECT id,'equipment','Farm Equipment','machine.png' FROM workspaces;
INSERT INTO categories SELECT id,'supplies','Farming Supplies','machine.png' FROM workspaces;
WITH listings(id,category_id,name,description,unit,city,price,stock,featured) AS (VALUES
 ('brown-eggs','eggs','Farm Fresh Brown Eggs','Fresh brown eggs packed in a sturdy tray, ready for family kitchens and small food businesses.','tray of 30','Silang, Cavite',28500,42,1),
 ('native-chicken','poultry','Native Free-Range Chicken','A native chicken listing from a fictional family-run farm in Batangas.','bird','Lipa, Batangas',42000,19,1),
 ('day-old-chicks','chicks','Day-Old Heritage Chicks','A small flock starter listing for growers with a prepared brooder and pickup plan.','chick','Baliwag, Bulacan',6500,60,1),
 ('duck-eggs','ducks','Fresh Duck Eggs','Whole duck eggs for home cooking or small-batch salted egg preparation.','tray of 12','Victoria, Laguna',19500,7,1),
 ('starter-feed','feeds','Poultry Starter Feed','Commercial starter feed listing for a small flock. Match the label to the age and species of your birds.','10 kg bag','San Rafael, Bulacan',39500,28,1),
 ('gravity-feeder','equipment','Gravity Poultry Feeder','Washable feeder with a wide base and removable reservoir for daily refills.','unit','Bay, Laguna',47500,4,1),
 ('coop-bedding','supplies','Rice Hull Coop Bedding','Dry rice hulls for topping up or refreshing clean, covered coop bedding.','5 kg sack','Tiaong, Quezon',14000,22,0),
 ('white-eggs','eggs','Fresh White Table Eggs','A dozen locally packed table eggs for everyday cooking.','dozen','Indang, Cavite',12500,30,0)
)
INSERT INTO products(workspace,id,category_id,name,description,unit,city,price,stock,featured)
SELECT w.id,l.* FROM workspaces w CROSS JOIN listings l;
INSERT INTO product_images(workspace,product_id,path,alt)
SELECT workspace,id,'/media/'||CASE category_id WHEN 'eggs' THEN 'eggs.jpg' WHEN 'poultry' THEN 'native.jpg' WHEN 'chicks' THEN 'chicks.jpg' WHEN 'ducks' THEN 'duck.jpg' WHEN 'feeds' THEN 'grain.jpg' WHEN 'equipment' THEN 'feeder.jpg' ELSE 'bedding.jpg' END,name FROM products;
WITH guides(id,title,category,summary,body,image) AS (VALUES
 ('first-flock','Getting ready for your first flock','Getting Started','Plan the coop, supplies and daily routine before bringing birds home.',
 'Start with your space. Set up a dry, shaded shelter with good airflow, protection from predators, and room to reach feeders and waterers.

 Write a daily checklist for water, feed, bedding and observation. Keep a simple record of feed purchases, egg collection and flock changes.

 Check local rules for keeping and transporting birds. Ask a qualified local veterinarian or agricultural office for health and welfare guidance.','/media/farmmanangement.jpg'),
 ('feeding-routine','A practical feeding routine','Feeding & Nutrition','Read feed labels, plan storage and keep track of daily use.',
 'Choose a labeled feed intended for your birds’ species and life stage. Compare bag size against how quickly your flock uses it.

 Store feed in a clean, dry container away from direct sun and pests. Rotate older stock first and keep the label for reference.

 Record how often you refill feeders and keep clean water available. Seek qualified advice before changing feed for birds with special needs.','/media/grain.jpg'),
 ('coop-checklist','A weekly coop checklist','Farm Management','Spot small maintenance issues before they become bigger jobs.',
 'Walk around the shelter and check for gaps, loose latches, and water pooling after rain. Wash feeders and waterers and let them dry before refilling.

 Check the bedding for wet spots and refill dry areas where needed. Keep a short log so repairs and supply purchases have an owner and a date.','/media/tipsfarm.jpg')
)
INSERT INTO articles(workspace,id,title,category,summary,body,image,published)
SELECT w.id,g.*,1 FROM workspaces w CROSS JOIN guides g;
INSERT INTO article_products SELECT id,'first-flock','day-old-chicks' FROM workspaces;
INSERT INTO article_products SELECT id,'feeding-routine','starter-feed' FROM workspaces;
INSERT INTO article_products SELECT id,'coop-checklist','coop-bedding' FROM workspaces;
