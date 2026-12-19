<?php

namespace Database\Seeders;

use App\Models\Activity;
use App\Models\AdminUser;
use App\Models\Announcement;
use App\Models\Banner;
use App\Models\ScienceArticle;
use App\Models\ScienceArticleCategory;
use App\Models\Specimen;
use App\Models\SpecimenCategory;
use App\Models\SpecimenImage;
use App\Models\VisitTimeSlot;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Optional local development demo data seeder.
 *
 * NOT called by DatabaseSeeder (keeps production & test seeders clean).
 * Run manually via: php artisan db:seed --class=DemoDataSeeder
 */
class DemoDataSeeder extends Seeder
{
    public function run(): void
    {
        $this->ensureDemoImages();

        $admin = AdminUser::query()->first();

        // 1. Specimen Categories (4)
        $categories = [
            ['code' => 'plant', 'name' => '植物标本', 'description' => '涵盖校园及周边维管植物腊叶、浸制与种子标本', 'sort_order' => 1],
            ['code' => 'insect', 'name' => '昆虫标本', 'description' => '鳞翅目、鞘翅目等特色昆虫针插与生态盒标本', 'sort_order' => 2],
            ['code' => 'vertebrate', 'name' => '脊椎动物标本', 'description' => '鸟类、两栖爬行及小型哺乳类剥制与骨骼标本', 'sort_order' => 3],
            ['code' => 'mineral', 'name' => '矿物岩石标本', 'description' => '典型造岩矿物、晶体与古生物化石教学标本', 'sort_order' => 4],
        ];

        $categoryMap = [];
        foreach ($categories as $cat) {
            $row = SpecimenCategory::query()->updateOrCreate(
                ['code' => $cat['code']],
                [
                    'name' => $cat['name'],
                    'description' => $cat['description'],
                    'sort_order' => $cat['sort_order'],
                    'is_enabled' => true,
                ],
            );
            $categoryMap[$cat['code']] = $row;
        }

        // 2. Specimens (8 published with stock & cover images)
        $specimensData = [
            [
                'code' => 'SP-PL-001',
                'cat' => 'plant',
                'name' => '银杏腊叶标本',
                'scientific_name' => 'Ginkgo biloba L.',
                'aliases' => '白果树、公孙树',
                'location' => '校园南门银杏大道',
                'date' => '2025-10-18',
                'collector' => '林清远',
                'source' => '校园野外采集',
                'morphology' => '叶片呈典型扇形，二叉状脉序清晰可见，叶柄细长，秋季转金黄色。',
                'science_value' => '裸子植物银杏纲唯一现存种，被誉为“植物界活化石”，极具演化研究价值。',
                'popular_intro' => '银杏在中生代侏罗纪曾广布全球，第四纪冰川后仅在中国自然留存，是校园秋季最具代表性的植物之一。',
                'preservation' => '压制干燥腊叶台纸装订，恒湿防虫保存',
                'storage' => '植物馆 A区-01号标本柜',
                'qty' => 8,
                'allow_borrow' => true,
                'views' => 326,
                'img' => 'demo/specimen-plant-ginkgo.png',
            ],
            [
                'code' => 'SP-PL-002',
                'cat' => 'plant',
                'name' => '水杉枝叶标本',
                'scientific_name' => 'Metasequoia glyptostroboides',
                'aliases' => '梳子杉',
                'location' => '校园植物园湿地北侧',
                'date' => '2025-09-12',
                'collector' => '周明哲',
                'source' => '植物园引种采制',
                'morphology' => '小枝对生，条形叶交互对生排成羽状二列，质地柔软。',
                'science_value' => '国家一级保护植物，20世纪40年代在中国湖北利川首次发现活体，轰动国际植物学界。',
                'popular_intro' => '曾被认为早已灭绝的水杉，如今在校园湿地茁壮生长，是珍贵的教学对照标本。',
                'preservation' => '腊叶压制覆膜装帧',
                'storage' => '植物馆 A区-02号标本柜',
                'qty' => 6,
                'allow_borrow' => true,
                'views' => 218,
                'img' => 'demo/specimen-plant-metasequoia.png',
            ],
            [
                'code' => 'SP-IN-001',
                'cat' => 'insect',
                'name' => '金斑喙凤蝶展翅标本',
                'scientific_name' => 'Teinopalpus aureus',
                'aliases' => '梦幻蝴蝶、蝶中皇后',
                'location' => '武夷山教学实习基地',
                'date' => '2024-05-22',
                'collector' => '陈思源',
                'source' => '科研单位合规调拨',
                'morphology' => '翅面翠绿带金属光泽，后翅中央具醒目金黄色大斑与细长尾突。',
                'science_value' => '中国特有珍稀蝶类，用于生态保护科普与鳞翅目形态教学展示。',
                'popular_intro' => '金斑喙凤蝶栖息于海拔千米以上的常绿阔叶林，本馆标本为珍贵馆藏展品，仅限馆内参观。',
                'preservation' => '防紫外线密封玻璃展盒避光恒湿保存',
                'storage' => '昆虫馆 B区-珍品恒湿展柜 01',
                'qty' => 2,
                'allow_borrow' => false,
                'views' => 542,
                'img' => 'demo/specimen-insect-butterfly.png',
            ],
            [
                'code' => 'SP-IN-002',
                'cat' => 'insect',
                'name' => '双叉犀金龟生态标本',
                'scientific_name' => 'Trypoxylus dichotomus',
                'aliases' => '独角仙',
                'location' => '校内后山栎树林',
                'date' => '2025-07-08',
                'collector' => '陈思源',
                'source' => '暑期生态调查采集',
                'morphology' => '雄虫头部具发达Y字形鹿角状头角，鞘翅黑褐色具光泽，体态健硕。',
                'science_value' => '鞘翅目金龟科典型代表，常用于昆虫外骨骼结构与性二态教学实验。',
                'popular_intro' => '独角仙是夏夜校园林间最受欢迎的“大力士”甲虫，支持教学课程申请借用。',
                'preservation' => '不锈钢昆虫针插固定，干燥盒密封防蛀',
                'storage' => '昆虫馆 B区-04号教学柜',
                'qty' => 10,
                'allow_borrow' => true,
                'views' => 289,
                'img' => 'demo/specimen-insect-beetle.png',
            ],
            [
                'code' => 'SP-VB-001',
                'cat' => 'vertebrate',
                'name' => '普通翠鸟生态剥制标本',
                'scientific_name' => 'Alcedo atthis',
                'aliases' => '钓鱼郎、翠雀',
                'location' => '校园镜湖芦苇荡',
                'date' => '2024-11-03',
                'collector' => '赵文博',
                'source' => '自然死亡救助移交制作',
                'morphology' => '背部与翅羽呈耀眼蓝绿色，腹部栗棕色，喙长而直，适配俯冲捕鱼。',
                'science_value' => '鸟类羽毛结构色光学原理与水鸟生态适应性教学的经典标本。',
                'popular_intro' => '翠鸟鲜艳的蓝色并非色素，而是羽毛微观结构对光线的散射形成，因此历经多年依然熠熠生辉。',
                'preservation' => '姿态剥制防尘罩保存',
                'storage' => '动物馆 C区-01号生态展柜',
                'qty' => 3,
                'allow_borrow' => false,
                'views' => 415,
                'img' => 'demo/specimen-vert-kingfisher.png',
            ],
            [
                'code' => 'SP-VB-002',
                'cat' => 'vertebrate',
                'name' => '中华大蟾蜍骨骼透明标本',
                'scientific_name' => 'Bufo gargarizans',
                'aliases' => '癞蛤蟆',
                'location' => '生命科学实验中心',
                'date' => '2025-04-15',
                'collector' => '赵文博',
                'source' => '教学实验透明染色制备',
                'morphology' => '软组织透明化处理，硬骨染紫红色、软骨染天蓝色，全身骨骼关节一览无余。',
                'science_value' => '两栖类比较解剖学核心教具，直观呈现脊椎与四肢带骨结构。',
                'popular_intro' => '透明骨骼标本结合茜素红与阿利新蓝双染色工艺，兼具科学严谨性与视觉美感。',
                'preservation' => '甘油密封玻璃标本瓶保存',
                'storage' => '动物馆 C区-05号教学柜',
                'qty' => 5,
                'allow_borrow' => true,
                'views' => 364,
                'img' => 'demo/specimen-vert-skeleton.png',
            ],
            [
                'code' => 'SP-MN-001',
                'cat' => 'mineral',
                'name' => '紫水晶晶簇标本',
                'scientific_name' => 'Amethyst (SiO2)',
                'aliases' => '紫石英',
                'location' => '地质系捐赠馆藏',
                'date' => '2023-06-20',
                'collector' => '地质教研室',
                'source' => '院系教学捐赠',
                'morphology' => '六方柱状晶体密集簇生于玄武岩晶洞内，呈深浅渐变紫罗兰色，玻璃光泽。',
                'science_value' => '三方晶系石英族典型代表，用于矿物晶体形态与致色离子教学。',
                'popular_intro' => '紫水晶的紫色源自晶体中微量的铁离子在自然辐射下的色心效应，是岩石矿物展区人气展品。',
                'preservation' => '防震亚克力底座避强光陈列',
                'storage' => '地学馆 D区-02号矿物柜',
                'qty' => 7,
                'allow_borrow' => true,
                'views' => 275,
                'img' => 'demo/specimen-mineral-amethyst.png',
            ],
            [
                'code' => 'SP-MN-002',
                'cat' => 'mineral',
                'name' => '三叶虫化石教学标本',
                'scientific_name' => 'Redlichia chinensis',
                'aliases' => '燕子石、蝙蝠石',
                'location' => '山东莱芜寒武系地层',
                'date' => '2024-08-14',
                'collector' => '地质教研室',
                'source' => '野外地质实习采集',
                'morphology' => '灰黄色页岩基质上完整保留头甲、胸节与尾甲，纵向三叶分界清晰。',
                'science_value' => '寒武纪标准标准化石，对地层对比与古海洋生态复原具有重要意义。',
                'popular_intro' => '距今约 5 亿年前的海洋霸主三叶虫，用石头定格了生命大爆发时代的精彩瞬间。',
                'preservation' => '干燥防震盒装保存',
                'storage' => '地学馆 D区-03号化石柜',
                'qty' => 12,
                'allow_borrow' => true,
                'views' => 310,
                'img' => 'demo/specimen-mineral-trilobite.png',
            ],
        ];

        $specimenMap = [];
        foreach ($specimensData as $item) {
            $specimen = Specimen::query()->where('specimen_code', $item['code'])->first();
            $isNew = $specimen === null;

            if ($isNew) {
                $specimen = Specimen::query()->create([
                    'category_id' => $categoryMap[$item['cat']]->id,
                    'specimen_code' => $item['code'],
                    'name' => $item['name'],
                    'scientific_name' => $item['scientific_name'],
                    'aliases' => $item['aliases'],
                    'collection_location' => $item['location'],
                    'collection_date' => $item['date'],
                    'collector' => $item['collector'],
                    'specimen_source' => $item['source'],
                    'morphology' => $item['morphology'],
                    'science_value' => $item['science_value'],
                    'popular_intro' => $item['popular_intro'],
                    'preservation_method' => $item['preservation'],
                    'storage_location' => $item['storage'],
                    'total_quantity' => $item['qty'],
                    'available_quantity' => $item['qty'],
                    'borrowed_quantity' => 0,
                    'abnormal_pending_quantity' => 0,
                    'allow_borrow' => $item['allow_borrow'],
                    'display_status' => 'published',
                    'view_count' => $item['views'],
                ]);

                if ($admin !== null && $item['qty'] > 0) {
                    $opNo = 'DEMO-INIT-'.$item['code'];
                    DB::table('specimen_inventory_logs')->insertOrIgnore([
                        [
                            'operation_no' => $opNo,
                            'specimen_id' => $specimen->id,
                            'balance_type' => 'total',
                            'change_type' => 'inbound',
                            'quantity_delta' => $item['qty'],
                            'before_quantity' => 0,
                            'after_quantity' => $item['qty'],
                            'reason' => '演示数据初始入库',
                            'operator_id' => $admin->id,
                            'created_at' => now(),
                        ],
                        [
                            'operation_no' => $opNo,
                            'specimen_id' => $specimen->id,
                            'balance_type' => 'available',
                            'change_type' => 'inbound',
                            'quantity_delta' => $item['qty'],
                            'before_quantity' => 0,
                            'after_quantity' => $item['qty'],
                            'reason' => '演示数据初始入库',
                            'operator_id' => $admin->id,
                            'created_at' => now(),
                        ],
                    ]);
                }
            }

            if (! SpecimenImage::query()->where('specimen_id', $specimen->id)->exists()) {
                $size = Storage::disk('public')->exists($item['img'])
                    ? (int) Storage::disk('public')->size($item['img'])
                    : 1024;
                SpecimenImage::query()->create([
                    'specimen_id' => $specimen->id,
                    'image_path' => $item['img'],
                    'original_name' => basename($item['img']),
                    'mime_type' => 'image/png',
                    'file_size_bytes' => max(1, $size),
                    'sort_order' => 1,
                    'is_cover' => true,
                ]);
            }

            $specimenMap[$item['code']] = $specimen;
        }

        // 3. Visit Time Slots (3)
        $slots = [
            ['name' => '上午场', 'start_time' => '09:00:00', 'end_time' => '11:30:00', 'capacity' => 60, 'description' => '适合个人参观与上午教学观摩', 'sort_order' => 1],
            ['name' => '下午场', 'start_time' => '14:00:00', 'end_time' => '16:30:00', 'capacity' => 80, 'description' => '常规开放时段，配备志愿者讲解', 'sort_order' => 2],
            ['name' => '研学专场', 'start_time' => '16:45:00', 'end_time' => '18:00:00', 'capacity' => 40, 'description' => '面向社团研学与课程专题参观', 'sort_order' => 3],
        ];
        foreach ($slots as $slot) {
            VisitTimeSlot::query()->updateOrCreate(
                ['name' => $slot['name']],
                [
                    'start_time' => $slot['start_time'],
                    'end_time' => $slot['end_time'],
                    'capacity' => $slot['capacity'],
                    'description' => $slot['description'],
                    'sort_order' => $slot['sort_order'],
                    'is_enabled' => true,
                ],
            );
        }

        // 4. Science Article Categories (2) & Articles (4)
        $artCat1 = ScienceArticleCategory::query()->updateOrCreate(
            ['name' => '自然探索'],
            ['sort_order' => 1, 'is_enabled' => true],
        );
        $artCat2 = ScienceArticleCategory::query()->updateOrCreate(
            ['name' => '标本制作工艺'],
            ['sort_order' => 2, 'is_enabled' => true],
        );

        $articles = [
            [
                'title' => '为什么翠鸟的蓝色羽毛百年不褪色？揭秘结构色奥秘',
                'category_id' => $artCat1->id,
                'cover' => 'demo/article-kingfisher.png',
                'summary' => '自然界最绚丽的蓝色往往并非来自色素，而是微纳米结构与光波干涉的杰作。',
                'content' => '<p>走进校园标本馆动物展区，许多人都会被普通翠鸟标本耀眼的翠蓝色吸引。令人惊奇的是，即便历经数十年馆藏，这抹蓝色依旧鲜亮如初。</p><h3>什么是结构色？</h3><p>与植物叶绿素等化学色素不同，翠鸟羽枝内部存在直径约数百纳米的海绵状角蛋白气孔结构。当白光照射时，蓝绿波段光线发生相长干涉而被强烈反射。</p><p>只要微观结构不被破坏，结构色就不会像普通染料那样氧化褪色。</p>',
                'author' => '校园标本馆科普团队',
                'is_pinned' => true,
                'views' => 428,
            ],
            [
                'title' => '从银杏到水杉：校园里的植物“活化石”图鉴',
                'category_id' => $artCat1->id,
                'cover' => 'demo/article-living-fossils.png',
                'summary' => '盘点校园中跨越亿年地质演化的孑遗植物，读懂叶片上的远古密码。',
                'content' => '<p>在我们的校园里，其实藏着数种跨越白垩纪与第四纪冰川的古老植物，其中最具代表性的便是银杏与水杉。</p><ul><li><strong>银杏</strong>：典型的二叉状叶脉，是现存种子植物中极为原始的脉序特征。</li><li><strong>水杉</strong>：柔软的羽状对生条形叶，秋季呈现温暖的铁锈红色。</li></ul><p>欢迎预约来馆近距离对比它们的腊叶标本与种子形态。</p>',
                'author' => '生命科学学院植物教研室',
                'is_pinned' => false,
                'views' => 312,
            ],
            [
                'title' => '新手入门：如何制作一份博物馆级植物腊叶标本',
                'category_id' => $artCat2->id,
                'cover' => 'demo/article-herbarium.png',
                'summary' => '从野外采集记录、吸水纸压制换纸到台纸装订与标签规范的全流程指南。',
                'content' => '<p>一份合格的科学腊叶标本，不仅要“好看”，更要承载完整的科学采集信息。</p><h3>四个关键步骤</h3><ol><li><strong>采集与编号</strong>：尽量保留花、果或典型枝叶，现场记录经纬度、生境与采集日期。</li><li><strong>整形压制</strong>：翻露部分叶背，便于日后观察气孔与绒毛特征。</li><li><strong>勤换吸水纸</strong>：前三天每日更换干燥吸水纸，防止发霉褐变。</li><li><strong>台纸装订</strong>：使用无酸台纸与棉线固定，并在右下角贴上标准采集标签。</li></ol>',
                'author' => '标本馆制作中心',
                'is_pinned' => false,
                'views' => 267,
            ],
            [
                'title' => '透明骨骼标本背后的双染色工艺',
                'category_id' => $artCat2->id,
                'cover' => 'demo/article-skeleton.png',
                'summary' => '茜素红染硬骨、阿利新蓝染软骨，让精密的骨骼系统在甘油中晶莹呈现。',
                'content' => '<p>透明骨骼标本是现代比较解剖学中极具魅力的教学工具。通过胰蛋白酶消化肌肉并辅以氢氧化钾透明化处理，使软组织呈现近乎水晶般的透光度。</p><p>随后利用<strong>阿利新蓝</strong>标记软骨、<strong>茜素红</strong>标记钙化硬骨，能够清晰展示脊椎动物胚胎发育与骨骼演化细节。</p>',
                'author' => '动物标本实验组',
                'is_pinned' => false,
                'views' => 195,
            ],
        ];

        foreach ($articles as $art) {
            ScienceArticle::query()->updateOrCreate(
                ['title' => $art['title']],
                [
                    'category_id' => $art['category_id'],
                    'cover_image_path' => $art['cover'],
                    'summary' => $art['summary'],
                    'content' => $art['content'],
                    'author' => $art['author'],
                    'status' => 'published',
                    'is_pinned' => $art['is_pinned'],
                    'published_at' => now()->subDays(3),
                    'view_count' => $art['views'],
                ],
            );
        }

        // 5. Science Activities (3 published, open for registration)
        $activities = [
            [
                'title' => '校园植物腊叶标本制作体验工坊',
                'category' => 'specimen_making',
                'cover' => 'demo/activity-herbarium.png',
                'intro' => '<p>由标本馆资深制作老师带队，从校园植物认知到亲手完成一份可带走的精装腊叶标本卡。</p><p>现场免费提供无酸台纸、标本夹、解剖针及植物图鉴工具书。</p>',
                'notice' => '请提前10分钟到达一楼报告厅签到，建议穿着便于户外采集的舒适鞋服。',
                'location' => '校园标本馆一楼多功能报告厅',
                'speaker' => '林清远 副教授',
                'reg_start' => now()->subDays(2),
                'reg_end' => now()->addDays(5),
                'start' => now()->addDays(6)->setTime(14, 0),
                'end' => now()->addDays(6)->setTime(16, 30),
                'capacity' => 30,
                'requires_review' => true,
            ],
            [
                'title' => '寒武纪生命大爆发：三叶虫与远古海洋专题讲座',
                'category' => 'lecture',
                'cover' => 'demo/activity-fossil.png',
                'intro' => '<p>结合馆藏寒武纪三叶虫与古生物化石标本，深入浅出讲述 5 亿年前海洋生态系统的奇妙演替。</p><p>讲座后将开放地学馆化石触摸观察互动环节。</p>',
                'notice' => '本场讲座无需审核，报名成功即锁定席位。',
                'location' => '标本馆学术报告厅 B201',
                'speaker' => '张明远 教授（地质学系）',
                'reg_start' => now()->subDay(),
                'reg_end' => now()->addDays(8),
                'start' => now()->addDays(9)->setTime(19, 0),
                'end' => now()->addDays(9)->setTime(20, 30),
                'capacity' => 80,
                'requires_review' => false,
            ],
            [
                'title' => '周末亲子与新生专场：沉浸式标本馆深度导览',
                'category' => 'campus_tour',
                'cover' => 'demo/activity-tour.png',
                'intro' => '<p>金牌志愿讲解员全程带队，串联植物、昆虫、脊椎动物、矿物四大核心展区，揭秘馆藏珍品背后的故事。</p>',
                'notice' => '参观期间请勿使用闪光灯拍摄珍稀昆虫与鸟类展柜。',
                'location' => '校园标本馆一楼序厅集合',
                'speaker' => '标本馆志愿讲解团',
                'reg_start' => now()->subDay(),
                'reg_end' => now()->addDays(11),
                'start' => now()->addDays(12)->setTime(10, 0),
                'end' => now()->addDays(12)->setTime(11, 30),
                'capacity' => 45,
                'requires_review' => false,
            ],
        ];

        $activityModels = [];
        foreach ($activities as $act) {
            $activityModels[] = Activity::query()->updateOrCreate(
                ['title' => $act['title']],
                [
                    'category' => $act['category'],
                    'cover_image_path' => $act['cover'],
                    'intro' => $act['intro'],
                    'notice' => $act['notice'],
                    'location' => $act['location'],
                    'speaker' => $act['speaker'],
                    'registration_start_at' => $act['reg_start'],
                    'registration_end_at' => $act['reg_end'],
                    'start_at' => $act['start'],
                    'end_at' => $act['end'],
                    'capacity' => $act['capacity'],
                    'requires_review' => $act['requires_review'],
                    'publish_status' => 'published',
                ],
            );
        }

        // 6. Announcements (3 published)
        $announcementsData = [
            [
                'title' => '关于校园标本馆本学期常规开放时间与预约须知的通知',
                'category' => 'open_notice',
                'publisher' => '校园标本馆管理办公室',
                'content' => '<p>各位师生及校园访客：</p><p>本学期校园标本馆常规开放时间为<strong>周二至周日 09:00 - 17:00</strong>（周一闭馆维护，法定节假日另行公告）。</p><p>请至少提前通过微信小程序预约参观时段，单次预约最多 15 人，到馆后凭预约编号在前台核验入馆。</p>',
                'is_pinned' => true,
                'views' => 512,
            ],
            [
                'title' => '教学标本借用线上申请流程升级公告',
                'category' => 'visit_notice',
                'publisher' => '标本资产管理组',
                'content' => '<p>为更好服务实验教学与科研展示，现已全面支持通过小程序在线提交标本借用申请并上传盖章证明材料。</p><p>审核通过后请按约定日期前往标本馆办理实物交接，归还时将由管理员现场清点验收。</p>',
                'is_pinned' => false,
                'views' => 246,
            ],
            [
                'title' => '珍稀昆虫与鸟类展区恒湿恒光保护提示',
                'category' => 'other_notice',
                'publisher' => '展陈保护组',
                'content' => '<p>昆虫馆与动物馆内珍稀标本对光照与温湿度较为敏感，参观时请关闭相机闪光灯，切勿拍打展柜玻璃，感谢大家共同守护自然遗产。</p>',
                'is_pinned' => false,
                'views' => 178,
            ],
        ];

        $announcementModels = [];
        foreach ($announcementsData as $ann) {
            $announcementModels[] = Announcement::query()->updateOrCreate(
                ['title' => $ann['title']],
                [
                    'category' => $ann['category'],
                    'publisher' => $ann['publisher'],
                    'content' => $ann['content'],
                    'is_pinned' => $ann['is_pinned'],
                    'status' => 'published',
                    'published_at' => now()->subDays(2),
                    'view_count' => $ann['views'],
                ],
            );
        }

        // 7. Banners (3 enabled, typed FKs)
        $bannersData = [
            [
                'title' => '镇馆之宝 · 金斑喙凤蝶特展',
                'image_path' => 'demo/banner-butterfly.png',
                'target_type' => 'specimen',
                'specimen_id' => $specimenMap['SP-IN-001']->id,
                'activity_id' => null,
                'announcement_id' => null,
                'science_article_id' => null,
                'sort_order' => 1,
            ],
            [
                'title' => '腊叶标本制作体验工坊火热报名中',
                'image_path' => 'demo/banner-workshop.png',
                'target_type' => 'activity',
                'specimen_id' => null,
                'activity_id' => $activityModels[0]->id,
                'announcement_id' => null,
                'science_article_id' => null,
                'sort_order' => 2,
            ],
            [
                'title' => '本学期开放时间与预约入馆指南',
                'image_path' => 'demo/banner-notice.png',
                'target_type' => 'announcement',
                'specimen_id' => null,
                'activity_id' => null,
                'announcement_id' => $announcementModels[0]->id,
                'science_article_id' => null,
                'sort_order' => 3,
            ],
        ];

        foreach ($bannersData as $ban) {
            Banner::query()->updateOrCreate(
                ['title' => $ban['title']],
                [
                    'image_path' => $ban['image_path'],
                    'target_type' => $ban['target_type'],
                    'specimen_id' => $ban['specimen_id'],
                    'activity_id' => $ban['activity_id'],
                    'announcement_id' => $ban['announcement_id'],
                    'science_article_id' => $ban['science_article_id'],
                    'sort_order' => $ban['sort_order'],
                    'is_enabled' => true,
                ],
            );
        }
    }

    /**
     * Generates clean gradient PNG placeholder covers into storage/app/public/demo/
     * using pure PHP zlib (no GD required), so Mini Program & Web Admin render real images offline.
     */
    private function ensureDemoImages(): void
    {
        $palettes = [
            'demo/specimen-plant-ginkgo.png' => [[30, 86, 49], [164, 202, 108]],
            'demo/specimen-plant-metasequoia.png' => [[24, 78, 62], [116, 179, 140]],
            'demo/specimen-insect-butterfly.png' => [[18, 72, 68], [218, 175, 65]],
            'demo/specimen-insect-beetle.png' => [[58, 42, 34], [156, 114, 78]],
            'demo/specimen-vert-kingfisher.png' => [[16, 88, 118], [46, 174, 186]],
            'demo/specimen-vert-skeleton.png' => [[45, 58, 92], [186, 85, 128]],
            'demo/specimen-mineral-amethyst.png' => [[78, 42, 112], [168, 118, 212]],
            'demo/specimen-mineral-trilobite.png' => [[102, 82, 58], [192, 168, 132]],
            'demo/article-kingfisher.png' => [[18, 96, 122], [74, 186, 178]],
            'demo/article-living-fossils.png' => [[34, 92, 54], [184, 168, 86]],
            'demo/article-herbarium.png' => [[46, 98, 66], [148, 188, 132]],
            'demo/article-skeleton.png' => [[38, 62, 102], [162, 102, 146]],
            'demo/activity-herbarium.png' => [[32, 96, 62], [134, 194, 118]],
            'demo/activity-fossil.png' => [[96, 74, 52], [184, 154, 116]],
            'demo/activity-tour.png' => [[26, 78, 96], [108, 176, 168]],
            'demo/banner-butterfly.png' => [[16, 68, 60], [212, 168, 64]],
            'demo/banner-workshop.png' => [[28, 84, 54], [142, 196, 122]],
            'demo/banner-notice.png' => [[24, 62, 92], [96, 156, 196]],
        ];

        $disk = Storage::disk('public');
        foreach ($palettes as $path => [$startRgb, $endRgb]) {
            if (! $disk->exists($path)) {
                $isBanner = str_starts_with($path, 'demo/banner-');
                $png = $this->createGradientPng($isBanner ? 750 : 480, $isBanner ? 340 : 320, $startRgb, $endRgb);
                $disk->put($path, $png);
            }
        }
    }

    /**
     * @param  array{0:int,1:int,2:int}  $c1
     * @param  array{0:int,1:int,2:int}  $c2
     */
    private function createGradientPng(int $width, int $height, array $c1, array $c2): string
    {
        $raw = '';
        for ($y = 0; $y < $height; $y++) {
            $raw .= "\x00"; // filter type 0
            $ty = $y / max(1, $height - 1);
            for ($x = 0; $x < $width; $x++) {
                $tx = $x / max(1, $width - 1);
                $t = 0.6 * $tx + 0.4 * $ty;
                $r = (int) round($c1[0] + ($c2[0] - $c1[0]) * $t);
                $g = (int) round($c1[1] + ($c2[1] - $c1[1]) * $t);
                $b = (int) round($c1[2] + ($c2[2] - $c1[2]) * $t);
                $raw .= chr($r).chr($g).chr($b);
            }
        }

        $ihdr = pack('NNCCCCC', $width, $height, 8, 2, 0, 0, 0);
        $idat = gzcompress($raw, 6);

        return "\x89PNG\r\n\x1a\n"
            .$this->pngChunk('IHDR', $ihdr)
            .$this->pngChunk('IDAT', $idat !== false ? $idat : '')
            .$this->pngChunk('IEND', '');
    }

    private function pngChunk(string $type, string $data): string
    {
        $crc = crc32($type.$data);

        return pack('N', strlen($data)).$type.$data.pack('N', $crc);
    }
}
